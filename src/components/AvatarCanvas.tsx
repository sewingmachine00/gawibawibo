import React, { useEffect, useRef } from 'react';
import { drawAvatar } from '../game/avatarRenderer';
import { calculateAvatarAlpha, calculateAvatarRadius } from '../game/rules';
import type { AvatarExpression, PlayerStatus } from '../game/types';

interface AvatarCanvasProps {
  color: string;
  score: number;
  name?: string;
  size?: number;
  dirX?: number;
  dirY?: number;
  isLeader?: boolean;
  status?: PlayerStatus;
  showLabel?: boolean;
  expressionOverride?: AvatarExpression;
  radiusOverride?: number;
  animate?: boolean;
  className?: string;
}

export function AvatarCanvas({
  color,
  score,
  name = '',
  size = 128,
  dirX = 0.4,
  dirY = 0.2,
  isLeader = false,
  status = 'NORMAL',
  showLabel = false,
  expressionOverride,
  radiusOverride,
  animate = true,
  className = '',
}: AvatarCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    color,
    score,
    name,
    size,
    dirX,
    dirY,
    isLeader,
    status,
    showLabel,
    expressionOverride,
    radiusOverride,
  });

  propsRef.current = {
    color,
    score,
    name,
    size,
    dirX,
    dirY,
    isLeader,
    status,
    showLabel,
    expressionOverride,
    radiusOverride,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const render = (now: number) => {
      const p = propsRef.current;
      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.round(p.size * dpr);
      if (canvas.width !== targetW || canvas.height !== targetW) {
        canvas.width = targetW;
        canvas.height = targetW;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, p.size, p.size);

      const radius = p.radiusOverride ?? Math.min(p.size * 0.34, calculateAvatarRadius(p.score));
      const alpha = calculateAvatarAlpha(p.score);

      drawAvatar(ctx, {
        x: p.size / 2,
        y: p.size / 2 + (p.isLeader ? 10 : 2),
        radius,
        color: p.color,
        alpha,
        dirX: p.dirX,
        dirY: p.dirY,
        score: p.score,
        status: p.status,
        isLeader: p.isLeader,
        name: p.name,
        showLabel: p.showLabel,
        nowMs: now,
        gaitPhase: animate ? now * 0.004 : 0,
        expressionOverride: p.expressionOverride,
      });

      ctx.restore();

      if (animate) {
        rafId = requestAnimationFrame(render);
      }
    };

    if (animate) {
      rafId = requestAnimationFrame(render);
    } else {
      render(performance.now());
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [animate, color, score, name, size, dirX, dirY, isLeader, status, showLabel, expressionOverride, radiusOverride]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={className}
      aria-hidden="true"
    />
  );
}
