import { useEffect, useRef, useState } from "react";

import {
  arrangeArtworkByTheme,
  startArtworkOrderAt,
} from "@/components/home/artwork-order";
import artworkAssets from "virtual:artwork-manifest";

const CONVEYOR_SPEED_PX_PER_SECOND = 68;
const CONVEYOR_START_DELAY_MS = 180;
const CONVEYOR_RAMP_DURATION_MS = 1200;
const WATERCOLOR_REVEAL_DURATION_MS = 1450;
const POINTER_FOLLOW_RATE = 7.5;
const POINTER_ARTWORK_SCALE = 0.12;
const POINTER_HOVER_RADIUS_RATIO = 0.65;

const VERTEX_SHADER = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  uniform sampler2D uTexture;
  uniform float uProgress;
  uniform float uSeed;
  uniform float uDelay;
  varying vec2 vUv;

  float hash(vec2 point) {
    return fract(sin(dot(point, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 point) {
    vec2 cell = floor(point);
    vec2 local = fract(point);
    vec2 blend = local * local * (3.0 - 2.0 * local);

    float bottomLeft = hash(cell);
    float bottomRight = hash(cell + vec2(1.0, 0.0));
    float topLeft = hash(cell + vec2(0.0, 1.0));
    float topRight = hash(cell + vec2(1.0, 1.0));

    return mix(
      mix(bottomLeft, bottomRight, blend.x),
      mix(topLeft, topRight, blend.x),
      blend.y
    );
  }

  float fbm(vec2 point) {
    float value = 0.0;
    float amplitude = 0.5;

    for (int octave = 0; octave < 4; octave++) {
      value += amplitude * noise(point);
      point = point * 2.03 + vec2(17.7, 9.2);
      amplitude *= 0.5;
    }

    return value;
  }

  vec2 blotCenter(float offset) {
    return vec2(
      0.12 + 0.76 * hash(vec2(uSeed + offset, 1.7 + offset)),
      0.12 + 0.76 * hash(vec2(3.1 + offset, uSeed + offset))
    );
  }

  void main() {
    vec4 artwork = texture2D(uTexture, vUv);
    float progress = clamp((uProgress - uDelay) / (1.0 - uDelay), 0.0, 1.0);
    float easedProgress = 1.0 - pow(1.0 - progress, 3.0);
    vec2 fieldUv = vec2(vUv.x, vUv.y * 0.82);
    vec2 seedOffset = vec2(uSeed * 4.3, uSeed * 7.1);

    float distanceToBlot = min(
      distance(fieldUv, blotCenter(0.0) * vec2(1.0, 0.82)),
      min(
        distance(fieldUv, blotCenter(2.4) * vec2(1.0, 0.82)),
        distance(fieldUv, blotCenter(5.8) * vec2(1.0, 0.82))
      )
    );
    float broadWash = fbm(vUv * 3.4 + seedOffset);
    float paperGrain = fbm(vUv * 11.0 + seedOffset * 1.7);
    float reach = mix(-0.22, 1.05, easedProgress);
    float wetEdge = reach - distanceToBlot
      + (broadWash - 0.5) * 0.34
      + (paperGrain - 0.5) * 0.075;
    float coverage = smoothstep(-0.035, 0.055, wetEdge);

    coverage *= smoothstep(0.0, 0.055, progress);
    coverage = mix(coverage, 1.0, smoothstep(0.9, 1.0, progress));

    float pigmentEdge = smoothstep(-0.015, 0.025, wetEdge)
      * (1.0 - smoothstep(0.025, 0.13, wetEdge));
    artwork.rgb *= 1.0 - pigmentEdge * (0.055 + paperGrain * 0.055);

    gl_FragColor = vec4(artwork.rgb, artwork.a * coverage);
    #include <colorspace_fragment>
  }
`;

const ARTWORK = startArtworkOrderAt(
  arrangeArtworkByTheme(artworkAssets),
  "map_territory_large_i01.png"
);

export function ArtworkConveyor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let frameId = 0;
    let cleanupScene: (() => void) | undefined;

    const initialize = async () => {
      try {
        const {
          LinearFilter,
          Mesh,
          MeshBasicMaterial,
          PerspectiveCamera,
          PlaneGeometry,
          Scene,
          ShaderMaterial,
          SRGBColorSpace,
          TextureLoader,
          WebGLRenderer,
        } = await import("three");
        if (disposed) return;

        const renderer = new WebGLRenderer({
          canvas,
          alpha: true,
          antialias: false,
          powerPreference: "high-performance",
          premultipliedAlpha: true,
        });
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = SRGBColorSpace;

        const scene = new Scene();
        const camera = new PerspectiveCamera(10, 1, 1, 5000);
        const geometry = new PlaneGeometry(1, 1);
        const textureLoader = new TextureLoader();
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const finePointer = window.matchMedia("(pointer: fine)");

        const textures = await Promise.all(
          ARTWORK.map(async (url) => {
            const texture = await textureLoader.loadAsync(url);
            texture.colorSpace = SRGBColorSpace;
            texture.minFilter = LinearFilter;
            texture.magFilter = LinearFilter;
            texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
            return texture;
          })
        );

        if (disposed) {
          textures.forEach((texture) => texture.dispose());
          geometry.dispose();
          renderer.dispose();
          renderer.forceContextLoss();
          return;
        }

        const shaderMaterials = textures.map(
          (texture, index) =>
            new ShaderMaterial({
              uniforms: {
                uTexture: { value: texture },
                uProgress: { value: reducedMotion.matches ? 1 : 0 },
                uSeed: { value: 0.173 + index * 0.619 },
                uDelay: { value: ((index * 7) % 9) * 0.0125 },
              },
              vertexShader: VERTEX_SHADER,
              fragmentShader: FRAGMENT_SHADER,
              transparent: true,
              depthTest: false,
              depthWrite: false,
            })
        );
        const basicMaterials = textures.map(
          (texture) =>
            new MeshBasicMaterial({
              map: texture,
              transparent: true,
              depthTest: false,
              depthWrite: false,
            })
        );
        const meshes = Array.from({ length: 2 }, (_, copyIndex) =>
          textures.map((_, itemIndex) => {
            const mesh = new Mesh(
              geometry,
              reducedMotion.matches ? basicMaterials[itemIndex] : shaderMaterials[itemIndex]
            );
            mesh.userData.copyIndex = copyIndex;
            mesh.userData.itemIndex = itemIndex;
            scene.add(mesh);
            return mesh;
          })
        ).flat();

        let viewportWidth = 0;
        let viewportHeight = 0;
        let slotWidth = 0;
        let gap = 0;
        let groupWidth = 0;
        let distance = 0;
        let initialAlignmentPending = true;
        let cameraDistance = 1000;
        let startedAt = performance.now();
        let previousFrameAt = startedAt;
        let revealSettled = reducedMotion.matches;
        let pointerTargetX = 0;
        let pointerTargetProximity = 0;
        let pointerX = 0;
        let pointerProximity = 0;

        const interactionEnabled = () => finePointer.matches && !reducedMotion.matches;

        const resetPointer = () => {
          pointerTargetX = 0;
          pointerTargetProximity = 0;
        };

        const handlePointerMove = (event: PointerEvent) => {
          if (!interactionEnabled()) {
            resetPointer();
            return;
          }

          const bounds = canvas.getBoundingClientRect();
          const centerX = bounds.left + bounds.width / 2;
          const centerY = bounds.top + bounds.height / 2;
          const verticalReach = Math.max(window.innerHeight * 0.32, 220);

          pointerTargetX = Math.max(
            -1,
            Math.min((event.clientX - centerX) / Math.max(bounds.width / 2, 1), 1)
          );
          pointerTargetProximity =
            1 - Math.min(Math.abs(event.clientY - centerY) / verticalReach, 1);
        };

        const handlePointerOut = (event: PointerEvent) => {
          if (event.relatedTarget === null) resetPointer();
        };

        const settleReveal = () => {
          if (revealSettled) return;
          meshes.forEach((mesh) => {
            mesh.material = basicMaterials[mesh.userData.itemIndex as number];
          });
          shaderMaterials.forEach((material) => material.dispose());
          revealSettled = true;
        };

        const updateMeshPositions = () => {
          meshes.forEach((mesh) => {
            const itemIndex = mesh.userData.itemIndex as number;
            const copyIndex = mesh.userData.copyIndex as number;

            mesh.position.set(
              copyIndex * groupWidth + itemIndex * (slotWidth + gap) + slotWidth / 2 - distance,
              viewportHeight / 2,
              0
            );
          });
        };

        const resize = () => {
          const bounds = canvas.getBoundingClientRect();
          viewportWidth = Math.max(bounds.width, 1);
          viewportHeight = Math.max(bounds.height, 1);
          slotWidth = Math.min(Math.max(viewportWidth * 0.085, 100), 136);
          gap = Math.min(Math.max(viewportWidth * 0.05, 32), 96);
          groupWidth = textures.length * (slotWidth + gap);
          if (initialAlignmentPending) {
            // The preferred first artwork lives at the start of each repeated
            // group. Align the second copy just beyond the right edge so it
            // enters the viewport from the direction the conveyor travels.
            distance = Math.max(groupWidth - viewportWidth, 0);
            initialAlignmentPending = false;
          } else {
            distance %= groupWidth;
          }

          meshes.forEach((mesh) => {
            const itemIndex = mesh.userData.itemIndex as number;
            const textureImage = textures[itemIndex].image as { width: number; height: number };
            const slotHeight = slotWidth * 0.75;
            const fit = Math.min(slotWidth / textureImage.width, slotHeight / textureImage.height);
            const baseScaleX = textureImage.width * fit;
            const baseScaleY = textureImage.height * fit;
            mesh.userData.baseScaleX = baseScaleX;
            mesh.userData.baseScaleY = baseScaleY;
            mesh.scale.set(baseScaleX, baseScaleY, 1);
          });

          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
          renderer.setSize(viewportWidth, viewportHeight, false);
          cameraDistance = Math.max(viewportWidth * 0.9, 900);
          camera.aspect = viewportWidth / viewportHeight;
          camera.fov =
            (2 * Math.atan(viewportHeight / (2 * cameraDistance)) * 180) / Math.PI;
          camera.far = cameraDistance + 2000;
          camera.position.set(viewportWidth / 2, viewportHeight / 2, cameraDistance);
          camera.lookAt(viewportWidth / 2, viewportHeight / 2, 0);
          camera.updateProjectionMatrix();
          updateMeshPositions();
        };

        const render = (now: number) => {
          const deltaSeconds = Math.min((now - previousFrameAt) / 1000, 0.05);
          const elapsed = now - startedAt;

          if (!reducedMotion.matches) {
            const rampProgress = Math.min(
              Math.max((elapsed - CONVEYOR_START_DELAY_MS) / CONVEYOR_RAMP_DURATION_MS, 0),
              1
            );
            const speedMultiplier = 1 - Math.pow(1 - rampProgress, 3);
            distance =
              (distance + deltaSeconds * CONVEYOR_SPEED_PX_PER_SECOND * speedMultiplier) % groupWidth;

            if (!revealSettled) {
              const revealProgress = Math.min(elapsed / WATERCOLOR_REVEAL_DURATION_MS, 1);
              shaderMaterials.forEach((material) => {
                material.uniforms.uProgress.value = revealProgress;
              });
              if (revealProgress >= 1) settleReveal();
            }
          }

          updateMeshPositions();

          const pointerFollow = 1 - Math.exp(-POINTER_FOLLOW_RATE * deltaSeconds);
          pointerX += (pointerTargetX - pointerX) * pointerFollow;
          pointerProximity +=
            (pointerTargetProximity - pointerProximity) * pointerFollow;

          const cameraCenterX = viewportWidth / 2;
          const cameraCenterY = viewportHeight / 2;
          camera.position.set(cameraCenterX, cameraCenterY, cameraDistance);
          camera.lookAt(cameraCenterX, cameraCenterY, 0);

          const pointerCanvasX = cameraCenterX + pointerX * cameraCenterX;
          let hoveredMesh: (typeof meshes)[number] | undefined;
          let closestDistance = Number.POSITIVE_INFINITY;
          meshes.forEach((mesh) => {
            const candidateDistance = Math.abs(mesh.position.x - pointerCanvasX);
            if (candidateDistance < closestDistance) {
              closestDistance = candidateDistance;
              hoveredMesh = mesh;
            }
          });
          const hoverRadius = slotWidth * POINTER_HOVER_RADIUS_RATIO;
          const hoverProgress = Math.max(1 - closestDistance / hoverRadius, 0);
          const hoverInfluence =
            pointerProximity * hoverProgress * hoverProgress * (3 - 2 * hoverProgress);

          meshes.forEach((mesh) => {
            const influence = mesh === hoveredMesh ? hoverInfluence : 0;
            const targetScale = interactionEnabled()
              ? 1 + influence * POINTER_ARTWORK_SCALE
              : 1;
            const pointerScale =
              (mesh.userData.pointerScale as number | undefined) ?? 1;
            mesh.userData.pointerScale =
              pointerScale + (targetScale - pointerScale) * pointerFollow;
            mesh.scale.set(
              (mesh.userData.baseScaleX as number) * (mesh.userData.pointerScale as number),
              (mesh.userData.baseScaleY as number) * (mesh.userData.pointerScale as number),
              1
            );
            mesh.position.z = 0;
          });

          renderer.render(scene, camera);
          previousFrameAt = now;
          frameId = window.requestAnimationFrame(render);
        };

        const handleMotionPreference = () => {
          distance = 0;
          startedAt = performance.now();
          previousFrameAt = startedAt;
          resetPointer();
          if (reducedMotion.matches) {
            pointerX = 0;
            pointerProximity = 0;
            settleReveal();
          }
        };

        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(canvas);
        reducedMotion.addEventListener("change", handleMotionPreference);
        window.addEventListener("pointermove", handlePointerMove, { passive: true });
        window.addEventListener("pointerout", handlePointerOut);
        window.addEventListener("blur", resetPointer);
        resize();
        frameId = window.requestAnimationFrame(render);

        cleanupScene = () => {
          window.cancelAnimationFrame(frameId);
          resizeObserver.disconnect();
          reducedMotion.removeEventListener("change", handleMotionPreference);
          window.removeEventListener("pointermove", handlePointerMove);
          window.removeEventListener("pointerout", handlePointerOut);
          window.removeEventListener("blur", resetPointer);
          shaderMaterials.forEach((material) => material.dispose());
          basicMaterials.forEach((material) => material.dispose());
          textures.forEach((texture) => texture.dispose());
          geometry.dispose();
          renderer.dispose();
          renderer.forceContextLoss();
        };
      } catch (error) {
        console.warn("Watercolor artwork reveal unavailable; using the image fallback.", error);
        if (!disposed) setUseFallback(true);
      }
    };

    void initialize();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      cleanupScene?.();
    };
  }, []);

  return (
    <div
      className="absolute inset-x-0 top-1/2 h-[clamp(6rem,8vw,8rem)] -translate-y-1/2 overflow-hidden"
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className={useFallback ? "hidden" : "block h-full w-full"}
        data-watercolor-conveyor
        data-depth-responsive
      />
      <div
        className={`${useFallback ? "flex" : "hidden"} h-full w-max items-center gap-[clamp(2rem,5vw,6rem)]`}
      >
        {ARTWORK.map((artworkUrl) => (
          <span
            key={artworkUrl}
            className="block aspect-[4/3] w-[clamp(6.25rem,8.5vw,8.5rem)] shrink-0"
          >
            <img src={artworkUrl} alt="" decoding="async" className="h-full w-full object-contain" />
          </span>
        ))}
      </div>
    </div>
  );
}
