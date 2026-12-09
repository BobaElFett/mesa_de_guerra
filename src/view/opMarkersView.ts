import * as THREE from "three";
import { FACTIONS, GameState, factionAt, seatOf } from "../core/state";
import type { MarkerKind } from "../rules/operations";

// Marcadores de operación (11.ª): una ficha hexagonal del color del bando con un símbolo encima
// según lo que marca (trampa, señuelo, triangulado…).

const SYMBOL: Record<MarkerKind, string> = { trampa: "✸", senuelo: "◎", triangulado: "△", localizar: "⌖", inteligencia: "✉", enlace: "⛓" };
const NAME: Record<MarkerKind, string> = { trampa: "Trampa", senuelo: "Señuelo", triangulado: "Triangulado", localizar: "Localizar", inteligencia: "Información", enlace: "Enlace" };
export const MARKER_NAME = NAME;

function label(sym: string, color: string): THREE.SpriteMaterial {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(18,20,26,0.85)";
  g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill();
  g.strokeStyle = color; g.lineWidth = 4; g.stroke();
  g.fillStyle = "#f3f4f6"; g.font = "bold 34px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(sym, 32, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true });
}

export class OpMarkersView {
  readonly group = new THREE.Group();
  private items = new Map<string, THREE.Group>();
  private mats = new Map<string, THREE.SpriteMaterial>();

  sync(s: GameState) {
    const seen = new Set<string>();
    for (const m of s.opMarkers ?? []) {
      seen.add(m.id);
      let g = this.items.get(m.id);
      if (!g) {
        const color = FACTIONS[factionAt(s, m.player)].color;
        g = new THREE.Group();
        const token = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.22, 6),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.5 }));
        token.position.y = 0.11;
        token.castShadow = true;
        g.add(token);
        const key = `${m.kind}|${m.player}`;
        if (!this.mats.has(key)) this.mats.set(key, label(SYMBOL[m.kind], color));
        const sp = new THREE.Sprite(this.mats.get(key)!);
        sp.scale.set(0.9, 0.9, 1); sp.position.y = 0.9; sp.renderOrder = 20;
        g.add(sp);
        g.userData.label = `${NAME[m.kind]} (${FACTIONS[factionAt(s, m.player)].name})`;
        this.items.set(m.id, g);
        this.group.add(g);
      }
      g.position.set(m.x, 0, m.z);
    }
    // Balizas de teletransporte (11.ª): la misma ficha, con su símbolo
    for (const h of s.homers ?? []) {
      const id = `baliza-${h.unit}`;
      seen.add(id);
      let g = this.items.get(id);
      if (!g) {
        const color = FACTIONS[factionAt(s, h.player)].color;
        g = new THREE.Group();
        const token = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.3, 12),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.5, roughness: 0.4 }));
        token.position.y = 0.15; token.castShadow = true;
        g.add(token);
        const key = `baliza|${h.player}`;
        if (!this.mats.has(key)) this.mats.set(key, label("⌾", color));
        const sp = new THREE.Sprite(this.mats.get(key)!);
        sp.scale.set(0.9, 0.9, 1); sp.position.y = 0.9; sp.renderOrder = 20;
        g.add(sp);
        g.userData.label = "Baliza de teletransporte";
        this.items.set(id, g);
        this.group.add(g);
      }
      g.position.set(h.x, 0, h.z);
    }
    for (const [id, g] of this.items) if (!seen.has(id)) { this.group.remove(g); this.items.delete(id); }
  }
}
