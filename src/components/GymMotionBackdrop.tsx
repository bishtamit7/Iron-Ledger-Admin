import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

type SceneOrientation = 'landscape' | 'portrait';

interface BackdropScene {
  id: 'weights' | 'squat' | 'ropes' | 'battle';
  src: string;
  alt: string;
  orientation: SceneOrientation;
  objectPosition: string;
  accentGlow: string;
  initialScale: number;
  targetScale: number;
  initialX: string;
  targetX: string;
  initialY: string;
  targetY: string;
}

const SCENES: BackdropScene[] = [
  {
    id: 'weights',
    src: '/assets/aistudio/ai-generated-gym-weights-on-textured-background-fitness-concept-photo_cbb24cd4.jpg',
    alt: 'Heavy steel dumbbells resting on dark slate gym floor surrounded by chalk haze',
    orientation: 'landscape',
    objectPosition: 'center center',
    accentGlow: 'rgba(56, 189, 248, 0.14)',
    initialScale: 1.05,
    targetScale: 1.15,
    initialX: '-1.5%',
    targetX: '1.5%',
    initialY: '-1%',
    targetY: '1%',
  },
  {
    id: 'squat',
    src: '/assets/aistudio/images__4__897a9914.jpg',
    alt: 'Athlete performing heavy barbell squat inside dark gym rack illuminated by overhead spotlights and chalk dust',
    orientation: 'portrait',
    objectPosition: 'center 18%',
    accentGlow: 'rgba(249, 115, 22, 0.2)',
    initialScale: 1.03,
    targetScale: 1.11,
    initialX: '1%',
    targetX: '-1.5%',
    initialY: '1%',
    targetY: '-1.5%',
  },
  {
    id: 'ropes',
    src: '/assets/aistudio/images__2__b7070006.jpg',
    alt: 'Athlete training with battle ropes on dark gym turf floor under dramatic spotlights',
    orientation: 'portrait',
    objectPosition: 'center 16%',
    accentGlow: 'rgba(245, 158, 11, 0.18)',
    initialScale: 1.06,
    targetScale: 1.01,
    initialX: '-1%',
    targetX: '1.2%',
    initialY: '1.8%',
    targetY: '-1.2%',
  },
  {
    id: 'battle',
    src: '/assets/aistudio/images__1__6aee6470.jpg',
    alt: 'Athletes conditioning with plyometric boxes in dark athletic training studio',
    orientation: 'portrait',
    objectPosition: 'center 24%',
    accentGlow: 'rgba(249, 115, 22, 0.22)',
    initialScale: 1.02,
    targetScale: 1.1,
    initialX: '1.5%',
    targetX: '-1%',
    initialY: '-1.2%',
    targetY: '1.4%',
  },
];

const SLIDE_INTERVAL_MS = 8500;

interface ChalkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  isEmber: boolean;
  phase: number;
}

function ChalkParticleCanvas({
  intensity,
  disabled,
}: {
  intensity: 'login' | 'workspace';
  disabled: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count = intensity === 'login' ? 52 : 34;
    const baseOpacity = intensity === 'login' ? 1 : 0.72;

    const particles: ChalkParticle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.35) * 0.28,
      vy: -(0.18 + Math.random() * 0.42),
      radius: 0.8 + Math.random() * 2.1,
      alpha: (0.12 + Math.random() * 0.38) * baseOpacity,
      isEmber: idx % 5 === 0,
      phase: Math.random() * Math.PI * 2,
    }));

    let tick = 0;

    const render = () => {
      tick += 0.015;
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx + Math.sin(tick + p.phase) * 0.16;
        p.y += p.vy;

        if (p.y < -12) {
          p.y = height + 12;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;

        const twinkle = 0.75 + 0.25 * Math.sin(tick * 1.8 + p.phase);
        const alpha = p.alpha * twinkle;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        if (p.isEmber) {
          ctx.fillStyle = `rgba(249, 115, 22, ${alpha})`;
        } else {
          ctx.fillStyle = `rgba(226, 232, 240, ${alpha * 0.78})`;
        }
        ctx.fill();
      }

      animationId = window.requestAnimationFrame(render);
    };

    animationId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, [disabled, intensity]);

  if (disabled) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}

function getInitialSceneIndex(routePath?: string): number {
  if (!routePath) return 0;
  if (routePath.startsWith('/members') || routePath.startsWith('/memberships')) return 1;
  if (routePath.startsWith('/attendance')) return 2;
  if (routePath.startsWith('/plans') || routePath.startsWith('/payments')) return 3;
  return 0;
}

interface GymMotionBackdropProps {
  variant?: 'login' | 'workspace';
  routePath?: string;
}

export function GymMotionBackdrop({
  variant = 'workspace',
  routePath,
}: GymMotionBackdropProps) {
  const preferredIndex = useMemo(() => getInitialSceneIndex(routePath), [routePath]);
  const [activeIndex, setActiveIndex] = useState<number>(preferredIndex);
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const prefersReducedMotion = Boolean(useReducedMotion());

  // Sync opening scene smoothly when navigating between routes
  useEffect(() => {
    setActiveIndex(preferredIndex);
  }, [preferredIndex]);

  // Continuous cinematic reel cycle across the 4 reference scenes
  useEffect(() => {
    if (prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SCENES.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion]);

  const activeScene = SCENES[activeIndex];
  const isImageBroken = Boolean(failedSrcs[activeScene.src]);
  const basePlateSrc = SCENES[0].src;
  const isBasePlateBroken = Boolean(failedSrcs[basePlateSrc]);

  const markBroken = (src: string) => {
    setFailedSrcs((prev) => (prev[src] ? prev : { ...prev, [src]: true }));
  };

  const portraitOpacity = variant === 'login' ? 0.72 : 0.38;
  const landscapeOpacity = variant === 'login' ? 0.68 : 0.34;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#090b0f]"
      aria-hidden="true"
    >
      {/* Layer 0: Deep atmospheric carbon-iron radial foundation */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(249, 115, 22, 0.16), transparent 46%), radial-gradient(circle at 82% 75%, rgba(56, 189, 248, 0.12), transparent 50%), linear-gradient(145deg, #090b0f 0%, #0f141c 52%, #090b0f 100%)',
        }}
      />

      {/* Layer 1: Softly breathing steel-slate wide canvas base texture */}
      {!isBasePlateBroken && (
        <motion.img
          src={basePlateSrc}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => markBroken(basePlateSrc)}
          animate={
            prefersReducedMotion
              ? { opacity: variant === 'login' ? 0.24 : 0.16 }
              : {
                  opacity: variant === 'login' ? [0.22, 0.32, 0.22] : [0.14, 0.2, 0.14],
                  scale: [1.06, 1.12, 1.06],
                  x: ['-1%', '1%', '-1%'],
                }
          }
          transition={{
            duration: 18,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="absolute inset-0 h-full w-full object-cover blur-[2px] saturate-75 will-change-transform"
        />
      )}

      {/* Layer 2: Active Reference Scene Reel (Landscape full-bleed OR Portrait feathered cinema stage) */}
      {!isImageBroken && (
        <AnimatePresence mode="sync">
          {activeScene.orientation === 'landscape' ? (
            <motion.img
              key={activeScene.id}
              src={activeScene.src}
              alt={activeScene.alt}
              referrerPolicy="no-referrer"
              onError={() => markBroken(activeScene.src)}
              initial={
                prefersReducedMotion
                  ? { opacity: landscapeOpacity }
                  : {
                      opacity: 0,
                      scale: activeScene.initialScale,
                      x: activeScene.initialX,
                      y: activeScene.initialY,
                    }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: landscapeOpacity }
                  : {
                      opacity: landscapeOpacity,
                      scale: activeScene.targetScale,
                      x: activeScene.targetX,
                      y: activeScene.targetY,
                    }
              }
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
              transition={{
                opacity: { duration: 1.8, ease: 'easeInOut' },
                scale: { duration: 9.2, ease: 'linear' },
                x: { duration: 9.2, ease: 'linear' },
                y: { duration: 9.2, ease: 'linear' },
              }}
              style={{ objectPosition: activeScene.objectPosition }}
              className="absolute inset-0 h-full w-full object-cover contrast-110 will-change-transform"
            />
          ) : (
            <motion.div
              key={activeScene.id}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.8, ease: 'easeInOut' }}
              className="absolute inset-0"
            >
              {/* Ambient diffused color echo across full viewport */}
              <motion.img
                src={activeScene.src}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => markBroken(activeScene.src)}
                animate={
                  prefersReducedMotion
                    ? { opacity: variant === 'login' ? 0.34 : 0.2 }
                    : {
                        opacity: variant === 'login' ? 0.36 : 0.22,
                        scale: [1.14, 1.22],
                      }
                }
                transition={{ duration: 9.2, ease: 'linear' }}
                className="absolute inset-0 h-full w-full object-cover blur-2xl saturate-125 will-change-transform"
              />

              {/* Crisp feathered portrait cinema stage so subject is never stretched or decapitated */}
              <div
                className={
                  variant === 'login'
                    ? 'absolute inset-y-0 right-0 w-full sm:w-[76vw] lg:w-[54vw] max-w-[720px] overflow-hidden'
                    : 'absolute inset-y-0 right-0 w-full sm:w-[68vw] lg:w-[48vw] max-w-[640px] overflow-hidden'
                }
                style={{
                  maskImage:
                    'radial-gradient(ellipse 74% 84% at 56% 48%, rgba(0,0,0,1) 36%, rgba(0,0,0,0.65) 62%, rgba(0,0,0,0) 96%)',
                  WebkitMaskImage:
                    'radial-gradient(ellipse 74% 84% at 56% 48%, rgba(0,0,0,1) 36%, rgba(0,0,0,0.65) 62%, rgba(0,0,0,0) 96%)',
                }}
              >
                <motion.img
                  src={activeScene.src}
                  alt={activeScene.alt}
                  referrerPolicy="no-referrer"
                  onError={() => markBroken(activeScene.src)}
                  initial={
                    prefersReducedMotion
                      ? { opacity: portraitOpacity }
                      : {
                          opacity: portraitOpacity,
                          scale: activeScene.initialScale,
                          x: activeScene.initialX,
                          y: activeScene.initialY,
                        }
                  }
                  animate={
                    prefersReducedMotion
                      ? { opacity: portraitOpacity }
                      : {
                          opacity: portraitOpacity,
                          scale: activeScene.targetScale,
                          x: activeScene.targetX,
                          y: activeScene.targetY,
                        }
                  }
                  transition={{
                    scale: { duration: 9.2, ease: 'linear' },
                    x: { duration: 9.2, ease: 'linear' },
                    y: { duration: 9.2, ease: 'linear' },
                  }}
                  style={{ objectPosition: activeScene.objectPosition }}
                  className="h-full w-full object-cover contrast-115 will-change-transform"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Layer 3: Sweeping overhead gym spotlight beams & drifting chalk-smoke haze */}
      {!prefersReducedMotion && (
        <>
          <motion.div
            animate={{
              x: ['-12%', '14%', '-12%'],
              opacity: variant === 'login' ? [0.32, 0.55, 0.32] : [0.18, 0.32, 0.18],
            }}
            transition={{
              duration: 14,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute -top-1/4 left-1/4 h-[140%] w-[44%] -rotate-18 will-change-transform"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(249,115,22,0.08) 42%, transparent 82%)',
              filter: 'blur(36px)',
            }}
          />

          <motion.div
            animate={{
              x: ['10%', '-14%', '10%'],
              y: ['-4%', '5%', '-4%'],
              opacity: variant === 'login' ? [0.28, 0.48, 0.28] : [0.14, 0.24, 0.14],
            }}
            transition={{
              duration: 19,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute inset-0 will-change-transform"
            style={{
              background: `radial-gradient(ellipse 52% 42% at 68% 36%, ${activeScene.accentGlow}, transparent 72%)`,
            }}
          />
        </>
      )}

      {/* Layer 4: Drifting chalk dust & warm spotlight ember motes */}
      <ChalkParticleCanvas intensity={variant} disabled={prefersReducedMotion} />

      {/* Layer 5: Anamorphic film vignette & legibility scrim */}
      <div
        className={
          variant === 'login'
            ? 'absolute inset-0 bg-gradient-to-t from-[#090b0f] via-[#090b0f]/45 to-[#090b0f]/70'
            : 'absolute inset-0 bg-gradient-to-br from-[#090b0f]/86 via-[#090b0f]/76 to-[#090b0f]/88 backdrop-blur-[1px]'
        }
      />
    </div>
  );
}
