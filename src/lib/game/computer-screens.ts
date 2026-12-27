import * as THREE from "three";
import {
  CSS3DObject,
  CSS3DRenderer,
} from "three/addons/renderers/CSS3DRenderer.js";
import {
  canUseComputer,
  MAX_LIVE_SCREENS,
  type ComputerStation,
} from "./computers";
import type { Section } from "./world";
import { ComputerCrt } from "./computer-crt";
import { mountCrtGame } from "./crt-game";
import { ComputerPower } from "./computer-power";
import { ScreenVisibility } from "./screen-visibility";

interface LiveScreen {
  station: ComputerStation;
  object: CSS3DObject;
  power: ComputerPower;
  dispose: () => void;
}

/** Real DOM in perspective, with a strict cap on live browsing contexts. */
export class ComputerScreens {
  private scene = new THREE.Scene();
  private renderer = new CSS3DRenderer();
  private dialog = document.createElement("dialog");
  private exitButton = document.createElement("button");
  private screens = new Map<string, LiveScreen>();
  private poweredOff = new Set<string>();
  private visibility = new ScreenVisibility();
  private active: ComputerStation | null = null;
  private crt: ComputerCrt;
  nearest: ComputerStation | null = null;
  visible = false;

  constructor(
    container: HTMLElement,
    private exit: () => void,
    private onPower: (powered: boolean) => void,
    private open: () => void,
  ) {
    this.dialog.className = "computer-layer";
    this.dialog.setAttribute("aria-label", "Computer game");
    this.renderer.domElement.className = "computer-perspective";
    // Focus/scrollIntoView in the iframe must not scroll the 3D projection plane.
    this.renderer.domElement.style.overflow = "clip";
    this.exitButton.className = "computer-exit";
    this.exitButton.textContent = "ESC · BACK TO CAMERA";
    this.exitButton.addEventListener("click", exit);
    // Modal dismissal handles Escape while the browser chrome has focus.
    // The engine uses native fullscreen exit for keys inside a foreign iframe.
    this.dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      this.exit();
    });
    this.dialog.append(this.renderer.domElement, this.exitButton);
    container.append(this.dialog);
    this.crt = new ComputerCrt(this.dialog);
    this.dialog.inert = true;
    this.dialog.show();
  }

  resize(width: number, height: number) {
    this.renderer.setSize(width, height);
  }

  isPowered(station: ComputerStation) {
    return !this.poweredOff.has(station.id);
  }

  focus(station: ComputerStation) {
    this.active = station;
    this.exitButton.textContent = "ESC · BACK TO CAMERA";
    this.dialog.inert = false;
    this.dialog.classList.add("is-browsing");
    this.dialog.close();
    this.dialog.showModal();
    for (const screen of this.screens.values()) {
      screen.power.setActive(screen.station.id === station.id);
    }
    this.exitButton.focus({ preventScroll: true });
  }

  useButtonToExit() {
    this.exitButton.textContent = "BACK TO CAMERA";
  }

  leave() {
    this.active = null;
    this.dialog.close();
    this.dialog.classList.remove("is-browsing");
    this.dialog.classList.remove("is-screen-flat");
    this.dialog.inert = true;
    this.dialog.show();
    for (const screen of this.screens.values()) {
      screen.power.setActive(false);
    }
  }

  private create(station: ComputerStation): LiveScreen {
    const element = document.createElement("div");
    element.className = `crt-browser ${station.kind === "computerCart" ? "explorer" : "navigator"}`;
    element.dataset.station = station.id;
    const title = document.createElement("div");
    title.className = "crt-title";
    title.textContent = "信号点";
    const close = document.createElement("button");
    close.textContent = "×";
    close.setAttribute("aria-label", "Leave computer");
    close.addEventListener("click", this.exit);
    title.append(close);
    const glass = document.createElement("div");
    glass.className = "crt-glass";
    glass.setAttribute("aria-hidden", "true");
    const picture = document.createElement("div");
    picture.className = "crt-picture";
    picture.append(title);
    const stopGame = mountCrtGame(picture);
    element.append(picture, glass);
    const detachCrt = this.crt.attach(element, picture, glass);
    const object = new CSS3DObject(element);
    object.position.copy(station.position);
    object.quaternion.copy(station.quaternion);
    object.scale.setScalar(station.width / 1000);
    element.inert = true;
    element.style.pointerEvents = "none";
    element.addEventListener("pointerdown", (event) => {
      if (this.active || this.nearest?.id !== station.id) return;
      event.preventDefault();
      event.stopPropagation();
      this.open();
    });
    this.scene.add(object);
    const power = new ComputerPower(
      station,
      element,
      !this.poweredOff.has(station.id),
      (powered) => {
        if (powered) this.poweredOff.delete(station.id);
        else this.poweredOff.add(station.id);
        this.onPower(powered);
      },
    );
    power.setActive(this.active?.id === station.id);
    this.scene.add(power.object);
    return {
      station,
      object,
      power,
      dispose: () => {
        stopGame();
        detachCrt();
        object.removeFromParent();
        power.dispose();
      },
    };
  }

  update(
    camera: THREE.PerspectiveCamera,
    sections: Iterable<Section>,
    playing: boolean,
  ) {
    const resident = [...sections];
    // Power state lives only as long as the resident section, independently of
    // the smaller live-page cache. Walking out of the world cannot grow it.
    const residentIds = new Set(
      resident.flatMap((section) => section.computers.map((station) => station.id)),
    );
    for (const id of this.poweredOff) {
      if (!residentIds.has(id)) this.poweredOff.delete(id);
    }
    camera.updateMatrixWorld();
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const candidates = resident
      .flatMap((section) => section.computers)
      .filter((station) => {
        if (this.active && station.id !== this.active.id) return false;
        const delta = station.position.clone().sub(camera.position);
        return (
          delta.lengthSq() < 18 * 18 &&
          delta.clone().normalize().dot(forward) > 0.3 &&
          delta.dot(station.normal) < -0.12
        );
      })
      .sort(
        (a, b) =>
          a.position.distanceToSquared(camera.position) -
          b.position.distanceToSquared(camera.position),
      );
    const visible: ComputerStation[] = [];
    if (candidates.length) {
      const meshes = resident.flatMap((section) => section.occluders);
      for (const station of candidates) {
        if (this.visibility.unobstructed(station, camera.position, meshes))
          visible.push(station);
        if (visible.length === MAX_LIVE_SCREENS) break;
      }
    }
    this.nearest =
      playing && !this.active
        ? (visible.find((station) => canUseComputer(station, camera)) ?? null)
        : null;
    for (const [id, screen] of this.screens) {
      // Keep a nearby page alive when looking away; release on distance/eviction.
      const exists = resident.some((section) =>
        section.computers.includes(screen.station),
      );
      if (
        !exists ||
        screen.station.position.distanceTo(camera.position) > 20 ||
        (!visible.includes(screen.station) &&
          visible.some((station) => !this.screens.has(station.id)))
      ) {
        screen.dispose();
        this.screens.delete(id);
      }
    }
    for (const station of visible) {
      if (!this.screens.has(station.id) && this.screens.size < MAX_LIVE_SCREENS)
        this.screens.set(station.id, this.create(station));
    }
    this.visible = false;
    for (const screen of this.screens.values()) {
      screen.object.visible =
        visible.includes(screen.station) &&
        (!this.active || screen.station.id === this.active.id);
      screen.power.object.visible = screen.object.visible;
      this.visible ||= screen.object.visible;
      if (!this.active) {
        const usable = this.nearest?.id === screen.station.id && this.isPowered(screen.station);
        screen.object.element.inert = !usable;
        screen.object.element.style.pointerEvents = usable ? "auto" : "none";
      }
    }
  }

  render(camera: THREE.PerspectiveCamera) {
    this.renderer.render(this.scene, camera);
    // Once face-on, flatten the equivalent projection for native iframe hit
    // testing. Some engines miss iframe clicks through cancelling 90° CSS
    // transforms. The same live DOM stays mounted at the exact glass position.
    const flat =
      !!this.active &&
      camera.quaternion.angleTo(this.active.quaternion) < 0.0005;
    this.dialog.classList.toggle("is-screen-flat", flat);
    if (flat && this.active) {
      const center = this.active.position.clone().project(camera);
      const { width, height } = this.renderer.getSize();
      this.screens.get(this.active.id)?.power.project(camera, width, height);
      const distance = this.active.position.distanceTo(camera.position);
      const scale =
        (this.active.width * camera.projectionMatrix.elements[5] * height) /
        (2 * distance * 1000);
      this.dialog.style.setProperty("--screen-scale", String(scale));
      this.dialog.style.setProperty(
        "--screen-x",
        `${((center.x + 1) * width) / 2}px`,
      );
      this.dialog.style.setProperty(
        "--screen-y",
        `${((1 - center.y) * height) / 2}px`,
      );
    }
  }

  dispose() {
    this.dialog.close();
    this.crt.dispose();
    for (const screen of this.screens.values()) {
      screen.dispose();
    }
    this.screens.clear();
    this.poweredOff.clear();
    this.dialog.remove();
  }
}
