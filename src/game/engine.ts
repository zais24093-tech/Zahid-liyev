import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildProceduralTextures, ProceduralTextures } from './textures';
import { buildWorld, WorldHandles } from './worldBuilder';
import { buildDesertWorld } from './desertBuilder';
import { buildOpenWorld } from './openWorldBuilder';
import { buildVehicleRig, VehicleRig } from './vehicles';
import {
  computeRivalInput,
  createVehicleState,
  stepVehiclePhysics,
} from './physics';
import { calculateRaceReward, createDefaultVisualMods, getUpgradedVehicleSpec } from './economy';
import { groundHeightAt } from './terrain';
import { GameAudio } from './audio';
import {
  CameraMode,
  EVENT_MAP,
  GameModeId,
  GameScreen,
  HudSnapshot,
  InputState,
  LightingMood,
  MAP_SPEC_MAP,
  MapId,
  RaceResult,
  RivalState,
  SaveState,
  VEHICLE_MAP,
  VehicleId,
  VehiclePhysicsState,
} from './types';

// Reusable scratch objects (zero allocations inside render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dummy = new THREE.Object3D();

interface SprayParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

interface TrafficVehicle {
  rig: VehicleRig;
  vehicleId: VehicleId;
  loop: { x: number; z: number }[];
  segIndex: number;
  segProgress: number; // 0..1 along current segment
  speed: number; // m/s
  heading: number;
  wheelSpin: number;
  roll: number;
  isBike: boolean;
  x: number;
  y: number;
  z: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onSaveUpdate: (save: SaveState) => void;
}

export class WinterRallyEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private world: WorldHandles;
  private audio: GameAudio;
  private isSoftwareGl: boolean;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private playerRig: VehicleRig;
  private playerPhysics: VehiclePhysicsState;
  private rivalRigs: VehicleRig[] = [];
  private rivals: RivalState[] = [];
  private traffic: TrafficVehicle[] = [];

  private sprayMesh: THREE.InstancedMesh;
  private sprayPool: SprayParticle[] = [];
  private sprayCursor = 0;

  private trackMesh: THREE.InstancedMesh;
  private trackCursor = 0;
  private trackDistAccum = 0;
  private lastTrackX = 0;
  private lastTrackZ = 0;

  private save: SaveState;
  private callbacks: EngineCallbacks;

  private screen: GameScreen = 'title';
  private mapId: MapId = 'snow';
  private mode: GameModeId = 'ice_race';
  private cameraMode: CameraMode = 'chase';
  private lightingMood: LightingMood = 'day';
  private previewVehicleId: VehicleId;
  private previewColorHex: string;

  private keysHeld = new Set<string>();
  private touchInput: Partial<InputState> = {};

  private lap = 1;
  private waypointIndex = 0;
  private checkpointsHit = 0;
  private timer = 0;
  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private driftBonus = 0;
  private coinsThisRun = 0;
  private checkpointBanner: string | null = null;
  private bannerTimer = 0;
  private result: RaceResult | null = null;

  private titleAngle = 0.52;
  private garageAngle = 1.35;
  private camPos = new THREE.Vector3(0, 6, -12);
  private camLook = new THREE.Vector3(0, 1.5, 0);
  private shakeTrauma = 0;

  private frameId = 0;
  private lastTime = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private sunOffset = new THREE.Vector3(-48, 52, -32);

  constructor(container: HTMLElement, initialSave: SaveState, callbacks: EngineCallbacks) {
    this.container = container;
    this.save = initialSave;
    this.callbacks = callbacks;
    this.previewVehicleId = initialSave.selectedVehicle;
    this.previewColorHex = initialSave.selectedColors[initialSave.selectedVehicle];
    this.mapId = initialSave.selectedMap ?? 'snow';
    this.mode = MAP_SPEC_MAP[this.mapId].defaultMode;
    this.audio = new GameAudio();

    // Detect software WebGL (SwiftShader/llvmpipe) to preserve identical visuals while staying responsive
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(probe.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8dff2');
    // Match horizon haze color so distant mountain peaks blend smoothly
    this.scene.fog = new THREE.FogExp2('#dde6ee', 0.0038);

    // Mandatory Studio PMREM environment map for crisp metallic & clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, w / Math.max(1, h), 0.3, 1300);

    // Warm winter sun key light paired with cool alpine sky/snow HemisphereLight fill
    this.hemiLight = new THREE.HemisphereLight('#9ec2eb', '#5d7491', 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#ffe4b8', 2.45);
    this.keyLight.position.copy(this.sunOffset);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 175;
    const sd = 48;
    this.keyLight.shadow.camera.left = -sd;
    this.keyLight.shadow.camera.right = sd;
    this.keyLight.shadow.camera.top = sd;
    this.keyLight.shadow.camera.bottom = -sd;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.04;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight('#9dc9f2', 0.45);
    this.rimLight.position.set(65, 58, 35);
    this.scene.add(this.rimLight);

    // Procedural textures & 3D world (Qarlı Vadi, Qızıl Çöl, or 6x6 Açıq Dünya)
    this.textures = buildProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.world =
      this.mapId === 'open_world'
        ? buildOpenWorld(this.textures)
        : this.mapId === 'desert'
          ? buildDesertWorld(this.textures)
          : buildWorld(this.textures);
    this.scene.add(this.world.group);

    // Pooled snow/ice spray particle ring buffer
    const maxSpray = 110;
    const sprayGeo = new THREE.IcosahedronGeometry(0.28, 0);
    const sprayMat = new THREE.MeshBasicMaterial({
      color: 0xeef7ff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.sprayMesh = new THREE.InstancedMesh(sprayGeo, sprayMat, maxSpray);
    this.sprayMesh.frustumCulled = false;
    for (let i = 0; i < maxSpray; i++) {
      this.sprayPool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.5,
        scale: 0,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.sprayMesh);

    // Persistent pooled tire tracks / skid marks on snow, mud, and glacier ice
    const maxTracks = 220;
    const trackGeo = new THREE.PlaneGeometry(0.42, 0.92);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      color: 0x3b4d63,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.trackMesh = new THREE.InstancedMesh(trackGeo, trackMat, maxTracks);
    this.trackMesh.frustumCulled = false;
    for (let i = 0; i < maxTracks; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.trackMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.trackMesh);

    // Spawn player vehicle
    const spawnX = this.mapId === 'open_world' ? 0 : this.mapId === 'desert' ? -24 : -6;
    const spawnZ = this.mapId === 'open_world' ? -18 : this.mapId === 'desert' ? -18 : -12;
    this.playerPhysics = createVehicleState(
      spawnX,
      spawnZ,
      this.mapId === 'open_world' ? 0 : Math.PI * 0.25,
      VEHICLE_MAP[this.previewVehicleId].stats.fuelCapacity,
      this.mapId,
    );
    this.playerRig = buildVehicleRig(this.previewVehicleId, this.previewColorHex, this.textures);
    this.playerRig.applyVisualMods(
      this.save.visualMods[this.previewVehicleId] ?? createDefaultVisualMods(),
    );
    this.scene.add(this.playerRig.root);
    this.syncVehicleToMesh(this.playerRig, this.playerPhysics);
    if (this.mapId === 'open_world') {
      this.spawnCityTraffic();
    }
    this.applyMapAtmosphereColors();
    this.applyLightingMood('day');

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event Listeners
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    document.body.dataset.state = 'title';
    this.lastTime = performance.now();
    this.emitHud();
    this.loop();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onVisibility = () => {
    if (document.hidden) this.clearInputs();
  };

  private clearInputs = () => {
    this.keysHeld.clear();
    this.touchInput = {};
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    this.keysHeld.add(code);

    if (this.screen === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startEvent(this.mode);
      return;
    }

    if (this.screen === 'playing') {
      this.audio.unlock();
      if (code === 'Escape' || code === 'KeyP') {
        this.setScreen('paused');
      } else if (code === 'KeyC') {
        this.cycleCamera();
      } else if (code === 'KeyR') {
        this.resetVehicleOnTrack();
      } else if (code === 'KeyE') {
        this.toggleAwd();
      } else if (code === 'KeyL') {
        this.cycleLightingMood();
      } else if (code === 'KeyM') {
        this.toggleMute();
      }
    } else if (this.screen === 'paused') {
      if (code === 'Escape' || code === 'KeyP') {
        this.setScreen('playing');
      } else if (code === 'KeyR') {
        this.startEvent(this.mode);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public setTouchControl(partial: Partial<InputState>): void {
    this.touchInput = { ...this.touchInput, ...partial };
  }

  public setSaveState(next: SaveState): void {
    this.save = next;
    if (this.screen !== 'garage') {
      this.swapPlayerMesh(next.selectedVehicle, next.selectedColors[next.selectedVehicle]);
    } else {
      this.playerRig.applyVisualMods(
        next.visualMods[this.previewVehicleId] ?? createDefaultVisualMods(),
      );
      this.playerRig.setColor(next.selectedColors[this.previewVehicleId] ?? this.previewColorHex);
    }
    this.emitHud();
  }

  public previewVehicle(id: VehicleId, colorHex: string): void {
    this.previewVehicleId = id;
    this.previewColorHex = colorHex;
    this.swapPlayerMesh(id, colorHex);
  }

  public switchMap(nextMap: MapId): void {
    if (nextMap === this.mapId && this.world) return;
    this.scene.remove(this.world.group);
    this.world.dispose();
    this.mapId = nextMap;
    this.mode = MAP_SPEC_MAP[nextMap].defaultMode;
    this.world =
      nextMap === 'open_world'
        ? buildOpenWorld(this.textures)
        : nextMap === 'desert'
          ? buildDesertWorld(this.textures)
          : buildWorld(this.textures);
    this.scene.add(this.world.group);
    this.clearRivals();
    this.clearTraffic();

    const showcaseX = nextMap === 'open_world' ? 0 : nextMap === 'desert' ? -24 : -6;
    const showcaseZ = nextMap === 'open_world' ? -18 : nextMap === 'desert' ? -18 : -12;
    this.playerPhysics = createVehicleState(
      showcaseX,
      showcaseZ,
      nextMap === 'open_world' ? 0 : Math.PI * 0.25,
      VEHICLE_MAP[this.save.selectedVehicle].stats.fuelCapacity,
      nextMap,
    );
    this.syncVehicleToMesh(this.playerRig, this.playerPhysics);
    if (nextMap === 'open_world' && this.screen !== 'garage') {
      this.spawnCityTraffic();
    }
    this.applyMapAtmosphereColors();
    this.applyLightingMood(this.lightingMood);
    this.emitHud();
  }

  private applyMapAtmosphereColors(): void {
    const sprayMat = this.sprayMesh.material as THREE.MeshBasicMaterial;
    const trackMat = this.trackMesh.material as THREE.MeshBasicMaterial;
    if (this.mapId === 'desert') {
      sprayMat.color.setHex(0xe8be80);
      trackMat.color.setHex(0x6e4324);
      trackMat.opacity = 0.38;
    } else if (this.mapId === 'open_world') {
      sprayMat.color.setHex(0xd4d8de);
      trackMat.color.setHex(0x111418);
      trackMat.opacity = 0.42;
    } else {
      sprayMat.color.setHex(0xeef7ff);
      trackMat.color.setHex(0x3b4d63);
      trackMat.opacity = 0.34;
    }
  }

  private swapPlayerMesh(id: VehicleId, colorHex: string): void {
    this.scene.remove(this.playerRig.root);
    this.playerRig = buildVehicleRig(id, colorHex, this.textures);
    this.playerRig.applyVisualMods(this.save.visualMods[id] ?? createDefaultVisualMods());
    this.playerRig.setHeadlightIntensity(
      this.lightingMood === 'night' ? 1.0 : this.lightingMood === 'golden' ? 0.55 : 0.0,
    );
    this.playerRig.setInteriorMode(this.cameraMode === 'hood' && this.screen === 'playing');
    this.scene.add(this.playerRig.root);
    this.syncVehicleToMesh(this.playerRig, this.playerPhysics);
  }

  public setScreen(next: GameScreen): void {
    this.screen = next;
    document.body.dataset.state =
      next === 'garage' || next === 'events' ? 'title' : next;
    this.clearInputs();
    if (next === 'garage') {
      this.clearRivals();
      this.clearTraffic();
      this.world.checkpointBeacon.visible = false;
      this.world.directionArrow.visible = false;
      for (const p of this.world.pickups) p.mesh.visible = false;
      // Place car cleanly on the sunlit showcase spot
      const gx = this.mapId === 'open_world' ? 0 : this.mapId === 'desert' ? -24 : 0;
      const gz = this.mapId === 'open_world' ? -18 : this.mapId === 'desert' ? -18 : 0;
      this.playerPhysics = createVehicleState(
        gx,
        gz,
        this.mapId === 'open_world' ? 0 : Math.PI * 0.25,
        100,
        this.mapId,
      );
      this.swapPlayerMesh(this.previewVehicleId, this.previewColorHex);
      this.playerRig.setInteriorMode(false);
      this.audio.silenceLoops();
    } else if (next === 'title') {
      this.world.checkpointBeacon.visible = false;
      this.world.directionArrow.visible = false;
      for (const p of this.world.pickups) p.mesh.visible = false;
      this.swapPlayerMesh(this.save.selectedVehicle, this.save.selectedColors[this.save.selectedVehicle]);
      this.playerRig.setInteriorMode(false);
      if (this.mapId === 'open_world' && this.traffic.length === 0) {
        this.spawnCityTraffic();
      }
      this.audio.silenceLoops();
    } else if (next === 'paused' || next === 'gameover') {
      this.playerRig.setInteriorMode(false);
      this.audio.silenceLoops();
    } else if (next === 'playing') {
      this.playerRig.setInteriorMode(this.cameraMode === 'hood');
      if (this.mapId === 'open_world' && this.traffic.length === 0) {
        this.spawnCityTraffic();
      }
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    this.emitHud();
  }

  public startEvent(modeId: GameModeId, fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    const ev = EVENT_MAP[modeId];
    if (ev.mapId !== this.mapId) {
      this.switchMap(ev.mapId);
    }
    this.mode = modeId;
    this.previewVehicleId = this.save.selectedVehicle;
    this.previewColorHex = this.save.selectedColors[this.save.selectedVehicle];

    const spec = VEHICLE_MAP[this.save.selectedVehicle];
    this.playerPhysics = createVehicleState(
      ev.startPos.x,
      ev.startPos.z,
      ev.startPos.heading,
      spec.stats.fuelCapacity,
      this.mapId,
    );
    this.swapPlayerMesh(this.save.selectedVehicle, this.save.selectedColors[this.save.selectedVehicle]);

    this.lap = 1;
    this.waypointIndex = 0;
    this.checkpointsHit = 0;
    this.timer = 0;
    this.driftBonus = 0;
    this.coinsThisRun = 0;
    this.checkpointBanner = null;
    this.bannerTimer = 0;
    this.result = null;
    this.countdownTimer =
      modeId === 'free_roam' || modeId === 'oasis_roam' || modeId === 'open_world_roam' ? 0 : 2.6;
    this.lastCountdownInt = 4;
    this.lastTrackX = this.playerPhysics.x;
    this.lastTrackZ = this.playerPhysics.z;
    this.trackDistAccum = 0;
    // Reset tire track buffer cleanly on new event
    for (let i = 0; i < this.trackMesh.count; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.trackMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
    // Restore pickups
    for (const p of this.world.pickups) {
      p.collected = false;
      p.respawnTimer = 0;
      p.mesh.visible = true;
    }

    this.clearRivals();
    if (this.mapId === 'open_world') {
      this.spawnCityTraffic();
    } else {
      this.clearTraffic();
    }
    if (ev.hasRivals) {
      const rivalSpecs: { name: string; id: VehicleId; color: string; offsetZ: number; offsetX: number; skill: number }[] =
        this.mapId === 'desert'
          ? [
              { name: 'Rauf Baja', id: 'desert_raptor', color: '#ea580c', offsetX: 5.5, offsetZ: -4.2, skill: 1.01 },
              { name: 'Tural Qala', id: 'g_wagon', color: '#1c222a', offsetX: 5.0, offsetZ: 4.2, skill: 0.94 },
            ]
          : this.mapId === 'open_world'
            ? [
                { name: 'Kənan GT', id: 'rally_sedan', color: '#dc2626', offsetX: 5.5, offsetZ: -4.0, skill: 1.01 },
                { name: 'Elvin H2R', id: 'moto_hyper', color: '#10b981', offsetX: -4.2, offsetZ: -4.5, skill: 0.96 },
              ]
            : [
                { name: 'Rauf Alpin', id: 'rally_x', color: '#e8eff5', offsetX: 5.5, offsetZ: -4.2, skill: 1.01 },
                { name: 'Tural Buz', id: 'g_wagon', color: '#166534', offsetX: 5.0, offsetZ: 4.2, skill: 0.94 },
              ];
      rivalSpecs.forEach((rs, idx) => {
        const rig = buildVehicleRig(rs.id, rs.color, this.textures);
        this.scene.add(rig.root);
        this.rivalRigs.push(rig);
        this.rivals.push({
          id: idx,
          name: rs.name,
          vehicleId: rs.id,
          color: rs.color,
          physics: createVehicleState(
            ev.startPos.x + rs.offsetX,
            ev.startPos.z + rs.offsetZ,
            ev.startPos.heading,
            100,
            this.mapId,
          ),
          waypointIndex: 0,
          lap: 1,
          finished: false,
          finishTime: 0,
          skill: rs.skill,
          totalProgress: 0,
        });
      });
    }

    // Snap chase camera behind the vehicle immediately on start
    const behindX = this.playerPhysics.x - Math.sin(this.playerPhysics.heading) * 9.5;
    const behindZ = this.playerPhysics.z - Math.cos(this.playerPhysics.heading) * 9.5;
    this.camPos.set(behindX, this.playerPhysics.y + 4.4, behindZ);
    this.camLook.set(this.playerPhysics.x, this.playerPhysics.y + 1.4, this.playerPhysics.z);

    this.updateCheckpointVisual();
    this.setScreen('playing');
  }

  private clearRivals(): void {
    for (const r of this.rivalRigs) {
      this.scene.remove(r.root);
    }
    this.rivalRigs = [];
    this.rivals = [];
  }

  private clearTraffic(): void {
    for (const tv of this.traffic) {
      this.scene.remove(tv.rig.root);
    }
    this.traffic = [];
  }

  private makeRectTrafficLoop(
    halfSize: number,
    ccw: boolean,
    laneOffset: number,
  ): { x: number; z: number }[] {
    // Shift loop perpendicular to forward travel direction (right-hand side in Three.js)
    const r = ccw ? halfSize + laneOffset : halfSize - laneOffset;
    if (ccw) {
      return [
        { x: -r, z: -r },
        { x: -r, z: r },
        { x: r, z: r },
        { x: r, z: -r },
      ];
    }
    return [
      { x: -r, z: -r },
      { x: r, z: -r },
      { x: r, z: r },
      { x: -r, z: r },
    ];
  }

  private spawnCityTraffic(): void {
    this.clearTraffic();
    if (this.mapId !== 'open_world') return;

    const innerCW = this.makeRectTrafficLoop(80, false, 4.0);
    const innerCCW = this.makeRectTrafficLoop(80, true, 4.0);
    const midCW = this.makeRectTrafficLoop(180, false, 3.8);
    const midCCW = this.makeRectTrafficLoop(180, true, 3.8);
    const outerCW = this.makeRectTrafficLoop(280, false, 4.2);
    const outerCCW = this.makeRectTrafficLoop(280, true, 4.2);

    // Central Grand Boulevard straight shuttle loop right beside player spawn!
    const boulevardSouth = [
      { x: -6.0, z: -260 },
      { x: -6.0, z: 260 },
      { x: 6.0, z: 260 },
      { x: 6.0, z: -260 },
    ];
    const boulevardNorth = [
      { x: 6.0, z: 260 },
      { x: 6.0, z: -260 },
      { x: -6.0, z: -260 },
      { x: -6.0, z: 260 },
    ];

    const configs: {
      id: VehicleId;
      color: string;
      loop: { x: number; z: number }[];
      segIndex: number;
      segProgress: number;
      speed: number;
    }[] = [
      // Visible right near downtown spawn on Central Grand Boulevard
      { id: 'rally_coupe', color: '#f8fafc', loop: boulevardSouth, segIndex: 0, segProgress: 0.49, speed: 15.5 },
      { id: 'moto_street', color: '#e11d48', loop: boulevardSouth, segIndex: 0, segProgress: 0.56, speed: 19.0 },
      { id: 'moto_hyper', color: '#10b981', loop: boulevardNorth, segIndex: 0, segProgress: 0.48, speed: 21.5 },
      { id: 'g_wagon', color: '#1c222a', loop: boulevardNorth, segIndex: 0, segProgress: 0.58, speed: 14.5 },

      // Inner Downtown Loop (±80)
      { id: 'rally_gt', color: '#1d4ed8', loop: innerCW, segIndex: 0, segProgress: 0.25, speed: 16.0 },
      { id: 'moto_dirt', color: '#f97316', loop: innerCW, segIndex: 2, segProgress: 0.4, speed: 18.0 },
      { id: 'rally_sedan', color: '#dc2626', loop: innerCCW, segIndex: 1, segProgress: 0.3, speed: 17.5 },
      { id: 'moto_adventure', color: '#0284c7', loop: innerCCW, segIndex: 3, segProgress: 0.6, speed: 16.5 },

      // Midtown Boulevard Loop (±180)
      { id: 'desert_raptor', color: '#ea580c', loop: midCW, segIndex: 0, segProgress: 0.5, speed: 18.5 },
      { id: 'moto_desert', color: '#facc15', loop: midCW, segIndex: 2, segProgress: 0.2, speed: 20.5 },
      { id: 'rally_v10', color: '#f59e0b', loop: midCCW, segIndex: 1, segProgress: 0.65, speed: 21.0 },
      { id: 'moto_street', color: '#1d4ed8', loop: midCCW, segIndex: 3, segProgress: 0.35, speed: 22.0 },

      // Outer Grand Ring Expressway (±280) — fast highway cruisers!
      { id: 'rally_hyper', color: '#06b6d4', loop: outerCW, segIndex: 0, segProgress: 0.3, speed: 25.0 },
      { id: 'moto_hyper', color: '#cbd5e1', loop: outerCW, segIndex: 2, segProgress: 0.55, speed: 26.5 },
      { id: 'rally_gt', color: '#eab308', loop: outerCCW, segIndex: 1, segProgress: 0.45, speed: 23.0 },
      { id: 'hummer_h2', color: '#dde4ea', loop: outerCCW, segIndex: 3, segProgress: 0.7, speed: 19.5 },
    ];

    const headIntensity =
      this.lightingMood === 'night' ? 1.0 : this.lightingMood === 'golden' ? 0.55 : 0.0;

    for (const c of configs) {
      const rig = buildVehicleRig(c.id, c.color, this.textures);
      rig.setHeadlightIntensity(headIntensity);
      this.scene.add(rig.root);

      const a = c.loop[c.segIndex];
      const b = c.loop[(c.segIndex + 1) % c.loop.length];
      const x = a.x + (b.x - a.x) * c.segProgress;
      const z = a.z + (b.z - a.z) * c.segProgress;
      const heading = Math.atan2(b.x - a.x, b.z - a.z);
      const y = groundHeightAt(x, z, 'open_world');
      rig.root.position.set(x, y, z);
      rig.root.rotation.set(0, heading, 0);

      this.traffic.push({
        rig,
        vehicleId: c.id,
        loop: c.loop,
        segIndex: c.segIndex,
        segProgress: c.segProgress,
        speed: c.speed,
        heading,
        wheelSpin: 0,
        roll: 0,
        isBike: Boolean(VEHICLE_MAP[c.id].isBike),
        x,
        y,
        z,
      });
    }
  }

  private updateCityTraffic(dt: number, allowPlayerBump: boolean): void {
    if (this.traffic.length === 0) return;

    for (const tv of this.traffic) {
      const a = tv.loop[tv.segIndex];
      const b = tv.loop[(tv.segIndex + 1) % tv.loop.length];
      const segLen = Math.max(1, Math.hypot(b.x - a.x, b.z - a.z));
      tv.segProgress += (tv.speed * dt) / segLen;

      if (tv.segProgress >= 1) {
        tv.segProgress -= 1;
        tv.segIndex = (tv.segIndex + 1) % tv.loop.length;
      }

      const na = tv.loop[tv.segIndex];
      const nb = tv.loop[(tv.segIndex + 1) % tv.loop.length];
      tv.x = na.x + (nb.x - na.x) * tv.segProgress;
      tv.z = na.z + (nb.z - na.z) * tv.segProgress;
      tv.y = groundHeightAt(tv.x, tv.z, 'open_world');

      const targetHeading = Math.atan2(nb.x - na.x, nb.z - na.z);
      let diff = targetHeading - tv.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnStep = Math.min(1, dt * 6.5) * diff;
      tv.heading += turnStep;

      // Subtle authentic motorcycle lean while turning intersections
      const targetRoll = tv.isBike ? Math.max(-0.42, Math.min(0.42, -diff * 0.65)) : 0;
      tv.roll += (targetRoll - tv.roll) * Math.min(1, dt * 8);

      const wr = VEHICLE_MAP[tv.vehicleId].stats.wheelRadius;
      tv.wheelSpin += (tv.speed * dt) / Math.max(0.2, wr);

      tv.rig.root.position.set(tv.x, tv.y, tv.z);
      tv.rig.root.rotation.set(0, tv.heading, 0);
      tv.rig.updateAnim(tv.wheelSpin, Math.max(-0.38, Math.min(0.38, diff * 0.8)), 0, tv.roll, 0.52, tv.speed * 3.6, 0);

      // Gentle soft bump-bounce collision so player feels NPC traffic without snagging
      if (allowPlayerBump) {
        const minDist = tv.isBike ? 2.1 : 3.05;
        const dx = this.playerPhysics.x - tv.x;
        const dz = this.playerPhysics.z - tv.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < minDist) {
          const nx = dx / d;
          const nz = dz / d;
          const push = (minDist - d) + 0.08;
          this.playerPhysics.x += nx * push;
          this.playerPhysics.z += nz * push;
          this.playerPhysics.vx += nx * 5.2;
          this.playerPhysics.vz += nz * 5.2;
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.24);
        }
      }
    }
  }

  public resetVehicleOnTrack(): void {
    const ev = EVENT_MAP[this.mode];
    const wp = ev.waypoints[Math.max(0, (this.waypointIndex - 1 + ev.waypoints.length) % ev.waypoints.length)];
    const target = ev.waypoints[this.waypointIndex % ev.waypoints.length];
    const h = Math.atan2(target.x - wp.x, target.z - wp.z);
    this.playerPhysics.x = wp.x;
    this.playerPhysics.z = wp.z;
    this.playerPhysics.y = groundHeightAt(wp.x, wp.z, this.mapId);
    this.playerPhysics.vx = 0;
    this.playerPhysics.vz = 0;
    this.playerPhysics.heading = h;
    this.playerPhysics.speed = 0;
    this.playerPhysics.fuel = Math.max(this.playerPhysics.fuel, 45);
    this.shakeTrauma = 0.25;
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'far', 'hood'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.playerRig.setInteriorMode(this.cameraMode === 'hood' && this.screen === 'playing');
    this.audio.playChime('click');
    const labels: Record<CameraMode, string> = {
      chase: 'Kamera: Yaxın',
      far: 'Kamera: Uzaq',
      hood: 'Kamera: İçəri (Kokpit)',
    };
    this.checkpointBanner = labels[this.cameraMode];
    this.bannerTimer = 0.9;
    this.emitHud();
  }

  public cycleLightingMood(): void {
    const order: LightingMood[] = ['day', 'golden', 'night'];
    const next = order[(order.indexOf(this.lightingMood) + 1) % order.length];
    this.applyLightingMood(next);
    this.audio.playChime('click');
    const labels: Record<LightingMood, string> = {
      day: 'Hava: Gündüz',
      golden: 'Hava: Qızıl Saat',
      night: 'Hava: Gecə',
    };
    this.checkpointBanner = labels[next];
    this.bannerTimer = 1.0;
    this.emitHud();
  }

  private applyLightingMood(mood: LightingMood): void {
    this.lightingMood = mood;
    const skyMat = this.world.skyMesh.material as THREE.ShaderMaterial;
    const fog = this.scene.fog as THREE.FogExp2;
    const isDesert = this.mapId === 'desert';

    if (mood === 'day') {
      const isOW = this.mapId === 'open_world';
      skyMat.uniforms.topColor.value.set(isDesert ? '#2868b0' : isOW ? '#2563a8' : '#3b73b5');
      skyMat.uniforms.midColor.value.set(isDesert ? '#e0b484' : isOW ? '#92c1ea' : '#a4c9ec');
      skyMat.uniforms.horizonColor.value.set(isDesert ? '#fae0b8' : isOW ? '#f7e8d8' : '#f4e2d3');
      skyMat.uniforms.sunDir.value.set(-0.55, 0.34, -0.76).normalize();
      this.sunOffset.set(-48, 52, -32);
      this.scene.background = new THREE.Color(isDesert ? '#efd2a6' : isOW ? '#c8dff2' : '#c8dff2');
      fog.color.set(isDesert ? '#edd0a4' : isOW ? '#cfe2f2' : '#dde6ee');
      fog.density = isDesert ? 0.0042 : isOW ? 0.0014 : 0.0038;
      this.hemiLight.color.set(isDesert ? '#ffdfb0' : isOW ? '#c2dcf5' : '#9ec2eb');
      this.hemiLight.groundColor.set(isDesert ? '#8c6239' : isOW ? '#4b5563' : '#5d7491');
      this.hemiLight.intensity = isDesert ? 0.88 : isOW ? 1.05 : 0.95;
      this.keyLight.color.set(isDesert ? '#ffdfa0' : isOW ? '#fff0d4' : '#ffe4b8');
      this.keyLight.intensity = isDesert ? 2.45 : isOW ? 2.5 : 2.2;
      this.rimLight.color.set(isDesert ? '#ffbf80' : '#9dc9f2');
      this.rimLight.intensity = isOW ? 0.62 : 0.45;
      this.scene.environmentIntensity = isDesert ? 0.56 : isOW ? 0.82 : 0.62;
      this.renderer.toneMappingExposure = isOW ? 0.98 : 0.94;
      this.playerRig.setHeadlightIntensity(0.0);
    } else if (mood === 'golden') {
      skyMat.uniforms.topColor.value.set(isDesert ? '#593b6b' : '#465b88');
      skyMat.uniforms.midColor.value.set(isDesert ? '#de784b' : '#d88f6c');
      skyMat.uniforms.horizonColor.value.set(isDesert ? '#ffad5e' : '#ffbd76');
      skyMat.uniforms.sunDir.value.set(-0.78, 0.14, -0.6).normalize();
      this.sunOffset.set(-72, 22, -44);
      this.scene.background = new THREE.Color(isDesert ? '#e88b54' : '#e3a776');
      fog.color.set(isDesert ? '#ec9660' : '#eab07d');
      fog.density = 0.0048;
      this.hemiLight.color.set(isDesert ? '#ffaa70' : '#f2be93');
      this.hemiLight.groundColor.set('#66483e');
      this.hemiLight.intensity = 0.58;
      this.keyLight.color.set('#ff8f3a');
      this.keyLight.intensity = 2.4;
      this.rimLight.color.set('#ffbf80');
      this.rimLight.intensity = 0.42;
      this.scene.environmentIntensity = 0.34;
      this.renderer.toneMappingExposure = 0.92;
      this.playerRig.setHeadlightIntensity(0.55);
    } else {
      skyMat.uniforms.topColor.value.set(isDesert ? '#121830' : '#0e203b');
      skyMat.uniforms.midColor.value.set(isDesert ? '#23284a' : '#193357');
      skyMat.uniforms.horizonColor.value.set(isDesert ? '#3d3c63' : '#2c4d78');
      skyMat.uniforms.sunDir.value.set(-0.3, 0.45, -0.84).normalize();
      this.sunOffset.set(-42, 46, -28);
      this.scene.background = new THREE.Color(isDesert ? '#23284a' : '#193357');
      fog.color.set(isDesert ? '#272c4d' : '#1d385c');
      fog.density = 0.0058;
      this.hemiLight.color.set(isDesert ? '#586ea6' : '#476ea3');
      this.hemiLight.groundColor.set('#122033');
      this.hemiLight.intensity = 0.36;
      this.keyLight.color.set('#7fa8de');
      this.keyLight.intensity = 0.52;
      this.rimLight.color.set('#4c78b0');
      this.rimLight.intensity = 0.2;
      this.scene.environmentIntensity = 0.14;
      this.renderer.toneMappingExposure = 0.88;
      this.playerRig.setHeadlightIntensity(1.0);
    }
    const npcHead = mood === 'night' ? 1.0 : mood === 'golden' ? 0.55 : 0.0;
    for (const tv of this.traffic) {
      tv.rig.setHeadlightIntensity(npcHead);
    }
  }

  private placeTireTracks(): void {
    const st = this.playerPhysics;
    const step = Math.hypot(st.x - this.lastTrackX, st.z - this.lastTrackZ);
    this.trackDistAccum += step;
    this.lastTrackX = st.x;
    this.lastTrackZ = st.z;
    if (this.trackDistAccum < 0.85) return;
    this.trackDistAccum = 0;

    const spec = VEHICLE_MAP[this.save.selectedVehicle];
    const halfTrack = spec.stats.trackWidth * 0.5;
    const sinH = Math.sin(st.heading);
    const cosH = Math.cos(st.heading);
    const backX = st.x - sinH * (spec.stats.wheelBase * 0.45);
    const backZ = st.z - cosH * (spec.stats.wheelBase * 0.45);

    for (const side of [-1, 1]) {
      const tx = backX + cosH * halfTrack * side;
      const tz = backZ - sinH * halfTrack * side;
      const ty = groundHeightAt(tx, tz, this.mapId) + 0.03;
      _dummy.position.set(tx, ty, tz);
      _dummy.rotation.set(0, st.heading, 0);
      _dummy.scale.set(1, 1, 1 + st.driftAmount * 0.6);
      _dummy.updateMatrix();
      this.trackMesh.setMatrixAt(this.trackCursor, _dummy.matrix);
      this.trackCursor = (this.trackCursor + 1) % this.trackMesh.count;
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
  }

  public toggleAwd(): void {
    this.playerPhysics.awd = !this.playerPhysics.awd;
    this.audio.playChime('click');
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitHud();
  }

  public playUiClick(): void {
    this.audio.playChime('click');
  }

  public playCashSound(): void {
    this.audio.playChime('cash');
  }

  private getCombinedInput(): InputState {
    return {
      throttle:
        this.keysHeld.has('KeyW') ||
        this.keysHeld.has('ArrowUp') ||
        Boolean(this.touchInput.throttle),
      brake:
        this.keysHeld.has('KeyS') ||
        this.keysHeld.has('ArrowDown') ||
        Boolean(this.touchInput.brake),
      left:
        this.keysHeld.has('KeyA') ||
        this.keysHeld.has('ArrowLeft') ||
        Boolean(this.touchInput.left),
      right:
        this.keysHeld.has('KeyD') ||
        this.keysHeld.has('ArrowRight') ||
        Boolean(this.touchInput.right),
      handbrake: this.keysHeld.has('Space') || Boolean(this.touchInput.handbrake),
      nitro:
        this.keysHeld.has('ShiftLeft') ||
        this.keysHeld.has('ShiftRight') ||
        Boolean(this.touchInput.nitro),
      steerAxis: this.touchInput.steerAxis ?? 0,
    };
  }

  private spawnSpray(x: number, y: number, z: number, vx: number, vz: number, amount: number): void {
    for (let i = 0; i < amount; i++) {
      const p = this.sprayPool[this.sprayCursor];
      this.sprayCursor = (this.sprayCursor + 1) % this.sprayPool.length;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + 0.15 + Math.random() * 0.15;
      p.z = z + (Math.random() - 0.5) * 0.6;
      p.vx = vx * 0.25 + (Math.random() - 0.5) * 2.4;
      p.vy = 1.6 + Math.random() * 2.4;
      p.vz = vz * 0.25 + (Math.random() - 0.5) * 2.4;
      p.age = 0;
      p.life = 0.35 + Math.random() * 0.32;
      p.scale = 0.7 + Math.random() * 0.85;
    }
  }

  private updateSpray(dt: number): void {
    for (let i = 0; i < this.sprayPool.length; i++) {
      const p = this.sprayPool[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.sprayMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 4.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const lifeRatio = 1 - p.age / p.life;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(p.scale * (0.4 + lifeRatio * 0.9));
      _dummy.updateMatrix();
      this.sprayMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sprayMesh.instanceMatrix.needsUpdate = true;
  }

  private syncVehicleToMesh(rig: VehicleRig, st: VehiclePhysicsState): void {
    rig.root.position.set(st.x, st.y, st.z);
    rig.root.rotation.set(0, st.heading, 0);
    rig.updateAnim(
      st.wheelSpin,
      st.steerAngle,
      st.pitch,
      st.roll,
      st.rpm,
      st.absSpeed * 3.6,
      st.landingImpact,
    );
  }

  private updateCheckpointVisual(): void {
    const ev = EVENT_MAP[this.mode];
    const wp = ev.waypoints[this.waypointIndex % ev.waypoints.length];
    const wy = groundHeightAt(wp.x, wp.z, this.mapId);
    this.world.checkpointBeacon.position.set(wp.x, wy, wp.z);
    this.world.checkpointBeacon.visible = this.screen === 'playing';
  }

  private finishRace(timedOut: boolean): void {
    const ev = EVENT_MAP[this.mode];
    const placement = this.getCurrentPlacement();
    const prizeMoney = calculateRaceReward(this.mode, placement, this.checkpointsHit, timedOut);

    const prevBest = this.save.bestTimes[this.mode];
    const isNewBest = !timedOut && (prevBest === undefined || this.timer < prevBest);
    const nextBestTimes = { ...this.save.bestTimes };
    if (isNewBest) {
      nextBestTimes[this.mode] = Math.round(this.timer * 100) / 100;
    }

    const nextCompleted = this.save.completedEvents.includes(this.mode)
      ? this.save.completedEvents
      : timedOut
        ? this.save.completedEvents
        : [...this.save.completedEvents, this.mode];

    this.save = {
      ...this.save,
      money: this.save.money + prizeMoney + this.driftBonus,
      bestTimes: nextBestTimes,
      completedEvents: nextCompleted,
      totalWins: this.save.totalWins + (!timedOut && placement === 1 ? 1 : 0),
      totalCheckpoints: this.save.totalCheckpoints + this.checkpointsHit,
    };
    this.callbacks.onSaveUpdate(this.save);

    this.result = {
      mode: this.mode,
      title: ev.title,
      won: !timedOut && placement === 1,
      placement,
      timeElapsed: this.timer,
      checkpointsHit: this.checkpointsHit,
      totalCheckpoints: ev.waypoints.length * ev.laps,
      prizeMoney: prizeMoney + this.driftBonus,
      isNewBest,
      timedOut,
    };

    this.audio.playChime('finish');
    this.setScreen('gameover');
  }

  private getCurrentPlacement(): number {
    if (!this.rivals.length) return 1;
    const ev = EVENT_MAP[this.mode];
    const n = ev.waypoints.length;
    const nextWp = ev.waypoints[this.waypointIndex % n];
    const dPlayer = Math.hypot(nextWp.x - this.playerPhysics.x, nextWp.z - this.playerPhysics.z);
    const playerProg = (this.lap - 1) * n + this.waypointIndex + Math.max(0, 1 - dPlayer / 60);
    let place = 1;
    for (const r of this.rivals) {
      const rWp = ev.waypoints[r.waypointIndex % n];
      const dR = Math.hypot(rWp.x - r.physics.x, rWp.z - r.physics.z);
      r.totalProgress = (r.lap - 1) * n + r.waypointIndex + Math.max(0, 1 - dR / 60);
      if (r.totalProgress > playerProg) place++;
    }
    return place;
  }

  private tick(dt: number): void {
    // Animate ambient landmarks on every screen (keep city airship safely above skyscrapers!)
    const nowSec = performance.now() * 0.001;
    if (this.mapId === 'open_world') {
      this.world.balloon.position.y = 84 + Math.sin(nowSec * 0.4) * 2.4;
      this.world.balloon.position.x = 18 + Math.sin(nowSec * 0.14) * 14;
      this.world.balloon.position.z = -24 + Math.cos(nowSec * 0.11) * 10;
    } else {
      this.world.balloon.position.y = 36 + Math.sin(nowSec * 0.42) * 2.1;
      this.world.balloon.position.x = 16 + Math.sin(nowSec * 0.14) * 9;
    }
    this.world.balloon.rotation.y = nowSec * 0.12;

    // Gentle falling snow / desert haze / city dust motes
    const snowArr = this.world.snowPoints.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < snowArr.length; i += 3) {
      snowArr[i + 1] -= dt * (this.mapId === 'open_world' ? 1.1 : 2.6);
      snowArr[i] += Math.sin(nowSec + i * 0.1) * dt * 0.7;
      if (snowArr[i + 1] < 0) snowArr[i + 1] = 44;
    }
    this.world.snowPoints.geometry.attributes.position.needsUpdate = true;

    // Cozy drifting cabin / campfire / off-road park dust smoke
    const smokeArr = this.world.chimneySmoke.geometry.attributes.position.array as Float32Array;
    const smokeBaseX =
      this.mapId === 'open_world' ? 120 : this.mapId === 'desert' ? -17.0 : -26.6;
    const smokeBaseY =
      this.mapId === 'open_world' ? 1.2 : this.mapId === 'desert' ? 1.8 : 7.4;
    const smokeBaseZ = this.mapId === 'open_world' ? 120 : null;
    const smokeMaxRise = this.mapId === 'open_world' ? 5.2 : 11;
    for (let i = 0; i < smokeArr.length; i += 3) {
      smokeArr[i + 1] += dt * (this.mapId === 'open_world' ? 0.65 : 1.45);
      smokeArr[i] += dt * 0.55;
      if (smokeArr[i + 1] > smokeBaseY + smokeMaxRise) {
        smokeArr[i + 1] = smokeBaseY;
        smokeArr[i] = smokeBaseX + (Math.random() - 0.5) * (this.mapId === 'open_world' ? 28 : 0.5);
        if (smokeBaseZ !== null) {
          smokeArr[i + 2] = smokeBaseZ + (Math.random() - 0.5) * 28;
        }
      }
    }
    this.world.chimneySmoke.geometry.attributes.position.needsUpdate = true;

    // Spin & bob collectible coins and fuel cans
    for (const p of this.world.pickups) {
      if (p.collected) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.collected = false;
          p.mesh.visible = true;
        }
        continue;
      }
      p.mesh.rotation.y += dt * 2.4;
      p.mesh.position.y = p.y + Math.sin(nowSec * 3.1 + p.id) * 0.22;
    }

    if (this.screen === 'title' || this.screen === 'events') {
      // Live hero showcase framing the sculpted 3D silhouette & mechanical suspension
      this.titleAngle += dt * 0.18;
      const rad = 8.4;
      const cx = this.playerPhysics.x + Math.sin(this.titleAngle) * rad;
      const cz = this.playerPhysics.z + Math.cos(this.titleAngle) * rad;
      this.camera.position.set(cx, this.playerPhysics.y + 2.45, cz);
      this.camera.lookAt(this.playerPhysics.x, this.playerPhysics.y + 0.96, this.playerPhysics.z);
      this.world.directionArrow.visible = false;
      this.updateCityTraffic(dt, false);
      this.updateSpray(dt);
    } else if (this.screen === 'garage') {
      this.garageAngle += dt * 0.28;
      const isBike = Boolean(VEHICLE_MAP[this.previewVehicleId].isBike);
      const rad = isBike ? 3.85 : 6.15;
      const cx = this.playerPhysics.x + Math.sin(this.garageAngle) * rad;
      const cz = this.playerPhysics.z + Math.cos(this.garageAngle) * rad;
      this.camera.position.set(cx, this.playerPhysics.y + (isBike ? 1.08 : 1.38), cz);
      this.camera.lookAt(this.playerPhysics.x, this.playerPhysics.y + (isBike ? 0.58 : 0.78), this.playerPhysics.z);
      this.updateSpray(dt);
    } else if (this.screen === 'playing') {
      const ev = EVENT_MAP[this.mode];
      const spec = getUpgradedVehicleSpec(
        this.save.selectedVehicle,
        this.save.upgrades[this.save.selectedVehicle],
      );

      if (this.bannerTimer > 0) {
        this.bannerTimer -= dt;
        if (this.bannerTimer <= 0) this.checkpointBanner = null;
      }

      if (this.countdownTimer > 0) {
        this.countdownTimer -= dt;
        const cInt = Math.ceil(this.countdownTimer);
        if (cInt < this.lastCountdownInt && cInt >= 1) {
          this.lastCountdownInt = cInt;
          this.audio.playChime('beep');
        }
        if (this.countdownTimer <= 0) {
          this.countdownTimer = 0;
          this.audio.playChime('go');
          this.checkpointBanner = 'START!';
          this.bannerTimer = 1.0;
        }
        this.playerRig.setBraking(true);
      } else {
        this.timer += dt;
        const input = this.getCombinedInput();
        stepVehiclePhysics(
          this.playerPhysics,
          spec,
          input,
          dt,
          this.world.obstacles,
          this.mode !== 'free_roam' && this.mode !== 'oasis_roam' && this.mode !== 'open_world_roam',
          this.mapId,
        );
        if (this.playerPhysics.landingImpact > 0.35) {
          this.shakeTrauma = Math.max(this.shakeTrauma, this.playerPhysics.landingImpact * 0.45);
        }
        this.playerRig.setBraking(input.brake || input.handbrake);
        this.playerRig.setNitroActive(input.nitro && input.throttle && this.playerPhysics.nitro > 2);
        this.placeTireTracks();

        // Collect spinning Gold Coins & Fuel Cans
        for (const p of this.world.pickups) {
          if (p.collected) continue;
          const d = Math.hypot(this.playerPhysics.x - p.x, this.playerPhysics.z - p.z);
          if (d < 3.0) {
            p.collected = true;
            p.respawnTimer = 40;
            p.mesh.visible = false;
            if (p.kind === 'coin') {
              this.coinsThisRun++;
              this.save = {
                ...this.save,
                money: this.save.money + 25,
                coinsCollected: this.save.coinsCollected + 1,
              };
              this.callbacks.onSaveUpdate(this.save);
              this.checkpointBanner = '+$25 QIZIL';
              this.bannerTimer = 0.85;
              this.audio.playChime('cash');
            } else {
              this.playerPhysics.fuel = Math.min(100, this.playerPhysics.fuel + 32);
              this.playerPhysics.nitro = Math.min(100, this.playerPhysics.nitro + 55);
              this.checkpointBanner = '+32% YANACAQ & NİTRO';
              this.bannerTimer = 1.05;
              this.audio.playChime('checkpoint');
            }
          }
        }

        // Snow & ice spray particles behind rear tires
        if (this.playerPhysics.absSpeed > 4.2 && (this.playerPhysics.driftAmount > 0.14 || this.playerPhysics.absSpeed > 11)) {
          const sinH = Math.sin(this.playerPhysics.heading);
          const cosH = Math.cos(this.playerPhysics.heading);
          const backX = this.playerPhysics.x - sinH * 1.45;
          const backZ = this.playerPhysics.z - cosH * 1.45;
          this.spawnSpray(
            backX + cosH * 0.78,
            this.playerPhysics.y,
            backZ - sinH * 0.78,
            -this.playerPhysics.vx,
            -this.playerPhysics.vz,
            1,
          );
          this.spawnSpray(
            backX - cosH * 0.78,
            this.playerPhysics.y,
            backZ + sinH * 0.78,
            -this.playerPhysics.vx,
            -this.playerPhysics.vz,
            1,
          );
        }

        // Accumulate modest drift bonus cash on icy lake / loose sand
        if (this.playerPhysics.driftAmount > 0.45 && this.playerPhysics.absSpeed > 9) {
          this.driftBonus = Math.min(140, this.driftBonus + Math.round(dt * 5));
        }

        // Step AI Rivals
        for (let i = 0; i < this.rivals.length; i++) {
          const r = this.rivals[i];
          const rSpec = VEHICLE_MAP[r.vehicleId];
          const rInput = computeRivalInput(r, ev.waypoints);
          // Modulate AI speed subtly via skill multiplier
          const scaledSpec = {
            ...rSpec,
            stats: { ...rSpec.stats, topSpeed: rSpec.stats.topSpeed * r.skill * 0.98 },
          };
          stepVehiclePhysics(r.physics, scaledSpec, rInput, dt, this.world.obstacles, false, this.mapId);
          this.syncVehicleToMesh(this.rivalRigs[i], r.physics);

          const rWp = ev.waypoints[r.waypointIndex % ev.waypoints.length];
          if (Math.hypot(r.physics.x - rWp.x, r.physics.z - rWp.z) < rWp.radius + 1.5) {
            r.waypointIndex++;
            if (r.waypointIndex >= ev.waypoints.length) {
              r.waypointIndex = 0;
              r.lap++;
              if (r.lap > ev.laps) {
                r.finished = true;
                r.finishTime = this.timer;
              }
            }
          }
        }

        // Checkpoint detection
        const wp = ev.waypoints[this.waypointIndex % ev.waypoints.length];
        const distWp = Math.hypot(this.playerPhysics.x - wp.x, this.playerPhysics.z - wp.z);
        if (distWp < wp.radius) {
          this.checkpointsHit++;
          if (this.mode === 'free_roam' || this.mode === 'oasis_roam' || this.mode === 'open_world_roam') {
            this.save = {
              ...this.save,
              money: this.save.money + ev.rewardCheckpoint,
              totalCheckpoints: this.save.totalCheckpoints + 1,
            };
            this.callbacks.onSaveUpdate(this.save);
            this.waypointIndex = (this.waypointIndex + 1) % ev.waypoints.length;
            this.checkpointBanner = `+$${ev.rewardCheckpoint}`;
            this.bannerTimer = 1.2;
            this.audio.playChime('cash');
            this.playerPhysics.fuel = Math.min(100, this.playerPhysics.fuel + 20); // partial refill on free roam checkpoints
          } else {
            this.waypointIndex++;
            this.audio.playChime('checkpoint');
            this.shakeTrauma = 0.16;
            if (this.waypointIndex >= ev.waypoints.length) {
              if (this.lap < ev.laps) {
                this.lap++;
                this.waypointIndex = 0;
                this.checkpointBanner = `DÖVRƏ ${this.lap}/${ev.laps}`;
                this.bannerTimer = 1.6;
              } else {
                this.finishRace(false);
                return;
              }
            } else {
              this.checkpointBanner = `NÖQTƏ +$${ev.rewardCheckpoint}`;
              this.bannerTimer = 1.0;
            }
          }
          this.updateCheckpointVisual();
        }

        // Race timer expiry
        if (ev.timeLimit > 0 && this.timer >= ev.timeLimit) {
          this.finishRace(true);
          return;
        }

        // Realistic multi-layer driving audio (vehicle profile, turbo, BOV, surface crunch, nitro, landing thud)
        const audioInput = this.getCombinedInput();
        const nitroActiveNow =
          audioInput.nitro && audioInput.throttle && this.playerPhysics.nitro > 2;
        this.audio.updateDriving(
          true,
          this.playerPhysics.rpm,
          Math.min(1, this.playerPhysics.absSpeed / spec.stats.topSpeed),
          this.playerPhysics.driftAmount,
          this.playerPhysics.surface,
          this.save.selectedVehicle,
          this.playerPhysics.gear,
          audioInput.throttle,
          nitroActiveNow,
          this.playerPhysics.landingImpact,
        );
      }

      this.syncVehicleToMesh(this.playerRig, this.playerPhysics);
      this.updateCityTraffic(dt, this.countdownTimer <= 0);
      this.updateSpray(dt);

      // Rotate floating direction arrow toward next checkpoint
      const targetWp = ev.waypoints[this.waypointIndex % ev.waypoints.length];
      this.world.directionArrow.visible = true;
      this.world.directionArrow.position.set(
        this.playerPhysics.x,
        this.playerPhysics.y + 3.1 + Math.sin(nowSec * 4) * 0.12,
        this.playerPhysics.z,
      );
      this.world.directionArrow.lookAt(
        targetWp.x,
        this.playerPhysics.y + 3.1,
        targetWp.z,
      );

      // Gentle beacon pulse rotation
      this.world.checkpointBeacon.rotation.y += dt * 1.4;

      // Follow shadow camera frustum around player
      this.keyLight.position.set(
        this.playerPhysics.x + this.sunOffset.x,
        this.playerPhysics.y + this.sunOffset.y,
        this.playerPhysics.z + this.sunOffset.z,
      );
      this.keyLight.target.position.set(this.playerPhysics.x, this.playerPhysics.y, this.playerPhysics.z);

      // Smooth damped camera follow with subtle FOV speed kick
      const sinH = Math.sin(this.playerPhysics.heading);
      const cosH = Math.cos(this.playerPhysics.heading);
      if (this.cameraMode === 'hood') {
        // True driver cockpit eye-line locked inside vehicle cab behind the live steering wheel & gauges
        _vecA.copy(this.playerRig.cockpitOffset);
        this.playerRig.body.localToWorld(_vecA);
        _vecB.set(
          this.playerRig.cockpitOffset.x * 0.6,
          this.playerRig.cockpitOffset.y - 0.16,
          this.playerRig.cockpitOffset.z + 16,
        );
        this.playerRig.body.localToWorld(_vecB);
        this.camPos.copy(_vecA);
        this.camLook.copy(_vecB);
      } else {
        const dist = this.cameraMode === 'far' ? 12.6 : 8.8;
        const height = this.cameraMode === 'far' ? 5.6 : 3.7;
        _vecA.set(
          this.playerPhysics.x - sinH * dist,
          this.playerPhysics.y + height,
          this.playerPhysics.z - cosH * dist,
        );
        // Prevent camera clipping below ground terrain
        const camGround = groundHeightAt(_vecA.x, _vecA.z, this.mapId);
        if (_vecA.y < camGround + 1.4) _vecA.y = camGround + 1.4;
        _vecB.set(
          this.playerPhysics.x + sinH * 3.8,
          this.playerPhysics.y + 1.45,
          this.playerPhysics.z + cosH * 3.8,
        );
        this.camPos.lerp(_vecA, 1 - Math.exp(-6.5 * dt));
        this.camLook.lerp(_vecB, 1 - Math.exp(-9.5 * dt));
      }

      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.8);
      const shakeAmt = this.shakeTrauma * this.shakeTrauma * 0.35;
      this.camera.position.set(
        this.camPos.x + (Math.random() - 0.5) * shakeAmt,
        this.camPos.y + (Math.random() - 0.5) * shakeAmt,
        this.camPos.z + (Math.random() - 0.5) * shakeAmt,
      );
      this.camera.lookAt(this.camLook);

      const baseFov = this.cameraMode === 'hood' ? 68 : 58;
      const targetFov = baseFov + Math.min(14, (this.playerPhysics.absSpeed / 36) * 14);
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Center sky dome around camera so horizon never approaches
    this.world.skyMesh.position.copy(this.camera.position);

    // Emit throttled HUD snapshot (~12Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const ev = EVENT_MAP[this.mode];
    const targetWp = ev.waypoints[this.waypointIndex % ev.waypoints.length];
    const input = this.getCombinedInput();
    this.callbacks.onHudUpdate({
      screen: this.screen,
      mapId: this.mapId,
      mode: this.mode,
      speedKmh: Math.round(this.playerPhysics.absSpeed * 3.6),
      gear: this.playerPhysics.gear,
      rpm: this.playerPhysics.rpm,
      fuel: Math.round(this.playerPhysics.fuel),
      nitro: Math.round(this.playerPhysics.nitro),
      awd: this.playerPhysics.awd,
      handbrake: input.handbrake,
      surface: this.playerPhysics.surface,
      money: this.save.money,
      lap: this.lap,
      totalLaps: ev.laps,
      checkpoint: this.checkpointsHit,
      totalCheckpoints: ev.waypoints.length * ev.laps,
      timer: this.timer,
      timeLimit: ev.timeLimit,
      placement: this.getCurrentPlacement(),
      totalRacers: ev.hasRivals ? this.rivals.length + 1 : 1,
      countdown: this.countdownTimer > 0 ? Math.ceil(this.countdownTimer) : 0,
      cameraMode: this.cameraMode,
      lightingMood: this.lightingMood,
      muted: this.audio.isMuted(),
      selectedVehicle: this.save.selectedVehicle,
      driftBonus: this.driftBonus,
      coinsThisRun: this.coinsThisRun,
      checkpointBanner: this.checkpointBanner,
      playerX: this.playerPhysics.x,
      playerZ: this.playerPhysics.z,
      playerHeading: this.playerPhysics.heading,
      targetX: this.screen === 'playing' ? targetWp.x : null,
      targetZ: this.screen === 'playing' ? targetWp.z : null,
      rivals: this.rivals.map((r) => ({ x: r.physics.x, z: r.physics.z })),
      result: this.result,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.004, rawDt));

    this.tick(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.audio.dispose();
    this.clearTraffic();
    this.world.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
