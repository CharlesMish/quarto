import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { SubMesh } from "@babylonjs/core/Meshes/subMesh";
import type { Scene } from "@babylonjs/core/scene";
import { P } from "../design/parameters";

type Finish = "foil" | "shell" | "metal" | "floor";
type Mapping = [number, number, number, number];

// One continuous print per leaf, including across the front bore panels.
// In leaf coordinates +u always runs outboard, and +v always runs forward.
// The sign of the chord distinguishes the outer leaf from its inner partner.
function leafMap(mesh: AbstractMesh): Mapping {
  const front = mesh.name.startsWith("F");
  const outer = mesh.name.includes("_OUTER_");
  const dims = front ? P.fl : P.rl;
  const rootInset = front && !outer ? 0.25 : 0;
  const sign = mesh.name[1] === "R" ? 1 : -1;
  return [
    mesh.position.x - sign * rootInset,
    mesh.position.z + (outer ? dims.chord / 2 : -rootInset),
    sign * (outer ? dims.outerSpan : dims.innerSpan - rootInset),
    (outer ? -1 : 1) * (dims.chord - rootInset),
  ];
}

const functions = `
float qLine(float d, float halfWidth) {
  float aa = max(0.0001, 0.55 * fwidth(d));
  return clamp(0.5 + (halfWidth - abs(d)) / (2.0 * aa), 0.0, min(1.0, halfWidth / aa));
}
float qSpot(vec2 p) { return exp(-dot(p,p)); }
`;

// A large reflected strip and a narrow glancing edge. Their direction is
// fixed in the room, so a turn or fold visibly changes the satin highlight.
const satin = `
vec3 qReflect = reflect(-viewDirectionW, normalW);
float qStrip = qReflect.x - 0.42 * qReflect.z + 0.12 * qReflect.y;
float qEdge = pow(1.0 - abs(clamp(dot(normalW,viewDirectionW), -1.0, 1.0)), 3.0);
float qRim = smoothstep(0.48, 0.86, qReflect.z) * 0.1 + 0.24 * qEdge;
float qGlint = 0.16 * exp(-14.0*qStrip*qStrip) + 0.14 * exp(-95.0*pow(abs(qStrip+0.38),2.0));
vec3 qLight = vec3(0.67, 0.89, 1.0) * (qGlint + qRim);
color.rgb *= clamp(0.72 + 0.12 * vPositionW.y, 0.65, 1.1);
`;

const foil = `
vec2 uvQ = qLeaf.xy;
vec2 ends = min(uvQ,1.0-uvQ);
float bevel = min(min(ends.x,ends.y), (ends.x+ends.y-0.065)*0.7071);
float diagonal = uvQ.x + 0.25 * (uvQ.y-0.5);
float trailing = 1.0-smoothstep(0.12,0.135,uvQ.y);
float tip = smoothstep(0.68,0.70,diagonal) * qLeaf.z;
vec3 finish = mix(vec3(0.37,0.61,0.72),vec3(1.06,1.12,1.05), 0.3+0.7*uvQ.y);
finish *= 1.0-0.28*tip;
finish *= 1.0-0.4*trailing;
finish *= 1.0 - 0.45*qLine(bevel-0.06,0.006);
finish *= 0.26 + 0.74*smoothstep(0.016,0.03,bevel);
float ink = max(qLine(diagonal-0.668,0.014),qLine(diagonal-0.61,0.006)) * qLeaf.z;
float root = (1.0-qLeaf.z) * qLine(uvQ.x-0.2,0.065);
finish *= 1.0 - 0.48 * root;
float edge = qLine(bevel-0.03,0.008);
float ticks = qLine(fract(uvQ.y*11.0+0.5)-0.5,0.22) * root * qLine(uvQ.x-0.2,0.027);
vec3 qBase = color.rgb*0.92;
vec3 printQ = qBase * finish + qLight*0.7 + vec3(0.44,0.49,0.42) * (ink + ticks + edge*0.6);
printQ += vec3(0.26,0.62,0.58)*qLine(uvQ.y-0.915,0.012)*smoothstep(0.05,0.14,ends.x);
color.rgb = mix(qBase*0.56 + qLight*0.65,printQ,qLeaf.w);
`;

const shell = `
float xq = abs(vPositionW.x), yq = vPositionW.y, zq = vPositionW.z;
float roof = smoothstep(0.7,0.9,normalW.y);
float nose = smoothstep(0.9,0.99,normalW.z);
float side = smoothstep(0.9,0.99,abs(normalW.x));
float panel = abs(fract((zq+0.2)/2.35) - 0.5) * 2.35;
float lower = qLine(yq-0.35,0.095);
float waist = qLine(yq-0.68,0.19) * side;
float sash = qLine(xq-0.58,0.095)*roof;
color.rgb *= vec3(0.9,1.04,1.17) * (1.0 - 0.5 * (waist + sash) - 0.4 * lower);
color.rgb += qLight*0.79;
color.rgb *= 1.0 - 0.65*qLine(panel,0.013);
color.rgb += vec3(0.25,0.42,0.48) * (qLine(panel-0.02,0.007) + roof*qLine(xq-0.727,0.015));
float bars = qLine(fract((zq+0.41*yq)*3.5)-0.5,0.21)*waist;
color.rgb += vec3(0.12,0.29,0.3) * bars * qLine(zq,0.62);
float bow = qLine(yq-xq*0.23-0.87,0.16)*nose;
color.rgb *= 1.0-0.69*bow;
float prowMark = qLine(yq-xq*0.23-0.85,0.025)*nose*smoothstep(0.04,0.12,xq);
float pair = qLine(xq-0.6,0.019)*roof * smoothstep(0.0,0.25,zq-2.4);
color.rgb += vec3(0.22,0.76,0.69) * (prowMark + pair);
`;

// Analytic light pool and contact falloff on the stage. The real shadows
// on Lite/Studio continue to come from the directional shadow map.
const floor = `
vec2 p = vPositionW.xz;
float r = length(p);
float pool = qSpot((p-vec2(-2.0,-3.0))*vec2(0.10,0.13));
float base = qSpot(max(abs(p)-vec2(0.52,4.93),0.0) * vec2(1.45,1.4));
float soft = qSpot(max(abs(p)-vec2(0.37,4.15),0.0) * vec2(0.34,0.5));
float ring = qLine(r-7.65,0.017);
float theta = atan(p.x,p.y) * 15.27887454;
float ticks = qLine(fract(theta+0.5)-0.5,0.05)*qLine(r-7.76,0.083);
float rails = qLine(abs(p.x)-2.3,0.016)*qLine(abs(p.y)-5.4,0.69);
float marks = qLine(abs(p.x)-6.66,0.02)*qLine(abs(p.y)-3.1,1.08);
color.rgb *= vec3(0.44,0.62,0.78) * (0.33 + pool);
color.rgb += vec3(0.024,0.058,0.064)*pool;
color.rgb += vec3(0.12,0.21,0.22) * (ring*0.52 + ticks*0.7 + rails + marks);
color.rgb *= 1.0 - 0.51*soft - 0.42*base;
`;

const finishes = { floor, foil: satin + foil, shell: satin + shell, metal: satin + "color.rgb += qLight*0.75;" };

/** Shader-only finish. No extra meshes, UV writes or changes to alpha/depth. */
class SurfaceFinish extends MaterialPluginBase {
  private readonly mapping = new WeakMap<AbstractMesh, Mapping>();

  constructor(material: StandardMaterial, private readonly kind: Finish, private readonly active: () => boolean) {
    // Register once the finish is known; Babylon asks for the injection
    // points synchronously at registration time.
    super(material, "QuartoFinish", 200, {}, false);
    this.registerForExtraEvents = true;
    this.doNotSerialize = true;
    this._pluginManager._addPlugin(this);
    this._enable(true);
  }

  getClassName(): string { return "QuartoFinish_" + this.kind; }

  getUniforms() {
    return { externalUniforms: this.kind === "foil" ? ["qActive", "qMap"] : ["qActive"] };
  }

  hardBindForSubMesh(_buffer: UniformBuffer, _scene: Scene, _engine: AbstractEngine, part: SubMesh) {
    const effect = part.effect;
    effect?.setFloat("qActive", this.active() ? 1 : 0);
    if (this.kind !== "foil") return;
    const mesh = part.getMesh();
    let map = this.mapping.get(mesh);
    if (!map) { map = leafMap(mesh); this.mapping.set(mesh, map); }
    effect?.setFloat4("qMap", ...map);
  }

  getCustomCode(shaderType: string): Record<string,string> | null {
    if (shaderType === "vertex") {
      return this.kind === "foil" ? {
        CUSTOM_VERTEX_DEFINITIONS: "varying vec4 qLeaf; uniform vec4 qMap;",
        CUSTOM_VERTEX_MAIN_BEGIN: `
          qLeaf = vec4((position.xz + qMap.xy) / vec2(qMap.z,abs(qMap.w)),
            step(qMap.w,0.0),abs(normal.y));`,
      } : null;
    }
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform float qActive;
        ${this.kind === "foil" ? "varying vec4 qLeaf;" : ""}
        ${functions}`,
      CUSTOM_FRAGMENT_BEFORE_FOG: `if (qActive > 0.5) { ${finishes[this.kind]} }`,
    };
  }
}

export function finishStage(material: StandardMaterial, active: () => boolean) {
  new SurfaceFinish(material, "floor", active);
}

export function finishPalette(material: StandardMaterial, role: string, active: () => boolean) {
  if (role === "pocket" || role === "core" || role === "receiver" || role === "lock") return;
  new SurfaceFinish(material, role === "folio" ? "foil" : role === "shell" ? "shell" : "metal", active);
}
