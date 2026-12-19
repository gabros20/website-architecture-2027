import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { GLSL3 } from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { vertex, fragment } from './generated/scenes/chair-turn/look';

gsap.registerPlugin(ScrollTrigger);

function Chair({ stage, reveal }) {
  const { nodes } = useGLTF('/iv/iv.glb', false, false);
  const { size, invalidate } = useThree();
  const drawn = useRef(false);
  const material = useRef(null);
  const uniforms = useMemo(() => ({
    progress: { value: 0 },
    aspect: { value: 1 },
    atlas: { value: nodes.Iv.material.map },
  }), [nodes]);

  useLayoutEffect(() => {
    material.current.uniforms.aspect.value = size.width / size.height;
    const el = stage.current;
    const pin = el.parentElement;
    const update = ({ progress }) => {
      el.style.setProperty('--p', progress.toFixed(4));
      material.current.uniforms.progress.value = Number(progress.toFixed(4));
      invalidate();
    };
    const trigger = ScrollTrigger.create({
      trigger: pin, start: 'top top', end: () => '+=' + (pin.offsetHeight - el.offsetHeight),
      onUpdate: update, onRefresh: update,
    });
    update(trigger);
    return () => trigger.kill();
  }, [size, stage, invalidate, uniforms]);

  return <mesh geometry={nodes.Iv.geometry} frustumCulled={false} onAfterRender={() => {
    if (drawn.current) return;
    drawn.current = true;
    performance.mark('chair:first-frame');
    reveal();
  }}>
    <rawShaderMaterial ref={material} glslVersion={GLSL3} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} />
  </mesh>;
}

export default function View(props) {
  return <Canvas className="site-scene__canvas" style={{ position: 'absolute' }} aria-hidden="true"
    gl={{ alpha: true, antialias: true, depth: true, powerPreference: 'default', premultipliedAlpha: false }}
    flat frameloop="demand" dpr={[1, innerWidth < 768 ? 1.5 : 2]}>
    <Suspense fallback={null}><Chair {...props} /></Suspense>
  </Canvas>;
}
