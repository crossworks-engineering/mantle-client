'use client';

/**
 * The card's face, talking (Project Bubble Chat, plan section 8). It is the
 * same face as everywhere else (ChatAvatar), with the mouth swapped about 6
 * times a second and a bounce, while `talking`. Only the mouth changes,
 * from the brain's own style, so it stays the same person; the stored avatar
 * never changes. A photo, a group and a style with one mouth bounce only.
 *
 * Reduced motion: no frames and no bounce. A hidden tab runs no timer.
 */
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { useAvatarStyle } from '@mantle/web-ui/avatar-style-provider';
import { loadAvatarStyle, loadedAvatarStyle } from '@mantle/web-ui/avatar';
import { avatarPartsOf } from '@mantle/web-ui/avatar-parts';
import { GeneratedAvatar } from '@mantle/web-ui/generated-avatar';
import { prefersReducedMotion } from '@mantle/web-ui/lib/motion';
import { cn } from '@mantle/web-ui/lib/utils';
import { ChatAvatar } from '@/components/messenger/chat-avatar';
import { TALK_FRAME_MS, TALK_MS, mouthFrames } from '@/lib/bubbles/mouths';

/** One bounce: a crouch, a high jump, a landing that gives, a small hop. It
 *  slows on the way up and speeds up on the way down, as a ball does. */
const UP = 'cubic-bezier(0.2, 0.7, 0.4, 1)';
const DOWN = 'cubic-bezier(0.6, 0, 0.8, 0.3)';
const BOUNCE: Keyframe[] = [
  { offset: 0, transform: 'translateY(0) scale(1, 1)' },
  { offset: 0.1, transform: 'translateY(0) scale(1.12, 0.86)', easing: UP },
  { offset: 0.38, transform: 'translateY(-16px) scale(0.95, 1.07)', easing: DOWN },
  { offset: 0.62, transform: 'translateY(0) scale(1.14, 0.84)', easing: UP },
  { offset: 0.78, transform: 'translateY(-5px) scale(1, 1)', easing: DOWN },
  { offset: 0.92, transform: 'translateY(0) scale(1.04, 0.96)' },
  { offset: 1, transform: 'translateY(0) scale(1, 1)' },
];
/** Three whole bounces in the time a new card's face talks. */
const BOUNCE_MS = TALK_MS / 3;

/** The tab is shown: a hidden one runs no timer. */
function useShown(): boolean {
  const [shown, setShown] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const on = () => setShown(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return shown;
}

export function TalkingAvatar({
  talking,
  ...face
}: ComponentProps<typeof ChatAvatar> & { talking: boolean }) {
  const { avatarStyle } = useAvatarStyle();
  const shown = useShown();
  const moving = talking && shown && !prefersReducedMotion();
  const boxRef = useRef<HTMLSpanElement>(null);
  const [frame, setFrame] = useState(0);

  const { kind = 'person', name } = face;
  const avatar = face.face?.avatar ?? null;
  const drawn = kind !== 'group' && !(kind === 'person' && face.face?.photo);
  const seed = kind === 'agent' ? avatar?.seed || face.face?.slug || name : avatar?.seed;
  const own = avatarPartsOf(avatar);
  const ownMouth = typeof own?.mouth === 'string' ? own.mouth : null;
  // The style's drawings are loaded on demand (web-ui avatar.ts): a face shown
  // before they land has no mouths yet, so the frames wait for the load.
  const [styleReady, setStyleReady] = useState(() => Boolean(loadedAvatarStyle(avatarStyle)));
  useEffect(() => {
    if (!drawn) return;
    let live = true;
    setStyleReady(Boolean(loadedAvatarStyle(avatarStyle)));
    loadAvatarStyle(avatarStyle).then(
      () => live && setStyleReady(true),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [drawn, avatarStyle]);
  const frames = useMemo(
    () =>
      drawn && seed && styleReady
        ? mouthFrames(loadedAvatarStyle(avatarStyle)?.variants.mouth, seed, ownMouth)
        : [],
    [drawn, seed, avatarStyle, ownMouth, styleReady],
  );

  // The mouth: the own one, then a frame, then the own one again, and so on.
  useEffect(() => {
    if (!moving || frames.length === 0) {
      setFrame(0);
      return;
    }
    let i = 0;
    const timer = window.setInterval(() => {
      i += 1;
      setFrame(i % 2 === 1 ? 1 + (Math.floor(i / 2) % frames.length) : 0);
    }, TALK_FRAME_MS);
    return () => window.clearInterval(timer);
  }, [moving, frames]);

  // The bounce, for every face, a photo too. At the end it finishes the one it
  // is in, so the face lands and does not snap back from the air.
  useEffect(() => {
    const node = boxRef.current;
    if (!moving || !node || typeof node.animate !== 'function') return;
    const run = node.animate(BOUNCE, { duration: BOUNCE_MS, iterations: Infinity });
    return () => {
      const done = Number(run.currentTime ?? 0) / BOUNCE_MS;
      run.effect?.updateTiming({ iterations: Math.max(1, Math.ceil(done)) });
    };
  }, [moving]);

  const mouth = frame > 0 ? frames[frame - 1] : undefined;
  const px = { xs: 24, sm: 32, md: 40, lg: 44 }[face.size ?? 'md'];
  return (
    <span
      ref={boxRef}
      data-testid="bubble-face"
      data-talking={moving ? 'true' : undefined}
      data-frame={frame}
      className={cn('inline-flex origin-bottom', face.className)}
    >
      {mouth && seed ? (
        <GeneratedAvatar seed={seed} parts={{ ...own, mouth }} size={px} />
      ) : (
        <ChatAvatar {...face} className={undefined} />
      )}
    </span>
  );
}
