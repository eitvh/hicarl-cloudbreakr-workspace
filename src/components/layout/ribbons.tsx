"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

export function Ribbons() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const toggle = useRef<(paused: boolean) => void>(() => {});

  useEffect(() => {
    const element = canvas.current!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let cleanup: (() => void) | undefined;

    async function mount() {
      const THREE = await import("three");
      if (disposed || !element.getContext("webgl2", { alpha: true, antialias: true })) return;
      const renderer = new THREE.WebGLRenderer({ canvas: element, alpha: true, antialias: true });
      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100);
      camera.position.z = 6;
      const uniforms = {
        time: { value: 0 }, dark: { value: true }, pointer: { value: new THREE.Vector2() },
      };
      const geometry = new THREE.PlaneGeometry(2, 2, 240, 48);
      // Bend each sheet along its length and twist its cross-section in depth.
      const sheets = [0, 1, 2, 3].map(layer => {
        const material = new THREE.ShaderMaterial({
          uniforms: { ...uniforms, layer: { value: layer } },
          side: THREE.DoubleSide,
          vertexShader: `
            uniform float time, layer;
            uniform vec2 pointer;
            varying vec2 coords;
            varying vec3 surface;
            void main() {
              float t = time*.32;
              float x = position.x;
              float v = position.y;
              float phase = layer*1.85;
              float edge = smoothstep(.12,1.1,abs(x));
              float bend = sin(3.8*x + phase + t)*.20
                         + cos(6.3*x - phase*.52 - t*.65)*.12;
              float y = -.29 - layer*.14 + edge*.44 + bend;
              y += .11*pointer.y*cos(3.*x+phase) + .09*pointer.x*x;
              float twist = 1.4*sin(2.9*x + phase + .68*t) + .18*pointer.x;
              float span = layer == 1. ? .074 : .37;
              float angle = twist + .43*v;
              y += span*v*cos(angle);
              float z = layer*.94 + span*v*sin(angle) + .1*cos(4.*x + phase);
              surface = vec3(x,y,z);
              coords = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(surface,1.);
            }`,
          fragmentShader: `
            uniform float time, layer;
            uniform bool dark;
            varying vec2 coords;
            varying vec3 surface;
            void main() {
              vec3 n = normalize(cross(dFdx(surface), dFdy(surface)));
              float v = coords.y;
              float light = .5+.5*dot(n,normalize(vec3(-.36,.8,.42)));
              float shine = pow(max(0.,dot(n,normalize(vec3(.04,.52,.86)))),16.);
              float border = min(v,1.-v);
              float rim = 1.-smoothstep(0.,1.8*fwidth(v),border);
              float folds = sin(v*135. + 1.4*sin(coords.x*5.+time*.31));
              float weave = folds * .025 * (1.-smoothstep(.006,.024,fwidth(v)));
              float intensity = clamp(.1 + light*.58 + v*.18 + weave,0.,1.);
              vec3 shadow = dark ? vec3(.065) : vec3(.16,.145,.13);
              vec3 silk = dark ? vec3(.72) : vec3(.84,.64,.49);
              vec3 highlight = dark ? vec3(1.) : vec3(1.,.91,.77);
              if (layer == 1.) {
                shadow = vec3(.48,.215,.024);
                silk = vec3(1.,.74,.12);
                highlight = vec3(1.,.95,.61);
              }
              vec3 color = mix(shadow,silk,intensity*intensity);
              color = mix(color,highlight,shine*.43 + rim*.55);
              gl_FragColor = vec4(color,1.);
            }`,
        });
        const sheet = new THREE.Mesh(geometry, material);
        sheet.frustumCulled = false;
        scene.add(sheet);
        return sheet;
      });
      function render() {
        uniforms.dark.value = document.documentElement.classList.contains("dark");
        renderer.render(scene,camera);
      }
      const resize = new ResizeObserver(() => {
        const { clientWidth: w, clientHeight: h } = element;
        if (!w || !h) return;
        renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        renderer.setSize(w,h,false);
        render();
      });
      resize.observe(element);
      const theme = new MutationObserver(render);
      theme.observe(document.documentElement, {attributes:true, attributeFilter:["class"]});
      const target = new THREE.Vector2();
      function move(event: PointerEvent) {
        target.set(event.clientX/innerWidth-.5,event.clientY/innerHeight-.5);
      }
      let last = 0;
      function animate(now: number) {
        if (now-last < 32) return;
        uniforms.time.value += Math.min(60,now-last)/1000;
        uniforms.pointer.value.lerp(target,.08);
        last = now;
        render();
      }
      let inView = false;
      let stopped = motion.matches;
      const updateLoop = () => renderer.setAnimationLoop(inView && !stopped ? animate : null);
      const visibility = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        updateLoop();
      });
      visibility.observe(element);
      toggle.current = value => {
        stopped = value;
        setPaused(value);
        updateLoop();
      };
      const sync = () => toggle.current(motion.matches);
      sync();
      setReady(true);
      window.addEventListener("pointermove",move);
      motion.addEventListener("change",sync);
      cleanup = () => {
        renderer.setAnimationLoop(null);
        motion.removeEventListener("change",sync);
        window.removeEventListener("pointermove",move);
        visibility.disconnect();
        theme.disconnect();
        resize.disconnect();
        sheets.forEach(sheet => sheet.material.dispose());
        geometry.dispose();
        renderer.dispose();
      };
    }
    void mount().catch(() => setReady(false));
    return () => { disposed = true; cleanup?.(); };
  }, []);

  return <>
    <div className="portal-ribbons" aria-hidden="true"><canvas ref={canvas} /></div>
    {ready && <button type="button" className="motion-control" aria-label={paused ? "Play animation" : "Pause animation"}
      onClick={() => toggle.current(!paused)}>
      {paused ? <Play size={15} /> : <Pause size={15} />}
    </button>}
  </>;
}
