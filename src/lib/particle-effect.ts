/**
 * Particle effect presets for ALAXEE
 * Time-based and module-specific particle behaviors
 */

import { ParticleSystem } from './particle-system';

// Time-based effect configurations
export interface TimeEffectConfig {
  id: 'dawn' | 'noon' | 'dusk' | 'night';
  name: string;
  particleColors: string[];
  particleCount: number;
  gravity: number;
  friction: number;
  bgGradient?: string;
}

export const TIME_EFFECTS: Record<TimeEffectConfig['id'], TimeEffectConfig> = {
  dawn: {
    id: 'dawn',
    name: '晨曦粒子流',
    particleColors: ['#FFD700', '#FFA500', '#FF6347', '#FFB6C1', '#FFE4B5'],
    particleCount: 120,
    gravity: 0.05,
    friction: 0.96,
    bgGradient: 'linear-gradient(135deg, #FFA500, #FFD700)',
  },
  noon: {
    id: 'noon',
    name: '光爆粒子',
    particleColors: ['#FFFFFF', '#FFFFE0', '#00FFFF', '#ADFF2F', '#7FFFD4'],
    particleCount: 150,
    gravity: 0,
    friction: 0.92,
    bgGradient: 'linear-gradient(135deg, #87CEEB, #00BFFF)',
  },
  dusk: {
    id: 'dusk',
    name: '蓝调涟漪',
    particleColors: ['#4169E1', '#8A2BE2', '#9370DB', '#4B0082', '#00008B'],
    particleCount: 100,
    gravity: -0.02,
    friction: 0.98,
    bgGradient: 'linear-gradient(135deg, #1E90FF, #4B0082)',
  },
  night: {
    id: 'night',
    name: '星尘闪烁',
    particleColors: ['#FFFFE0', '#FFFFFF', '#E0FFFF', '#D3D3D3', '#F0F8FF'],
    particleCount: 80,
    gravity: 0,
    friction: 0.99,
    bgGradient: 'linear-gradient(135deg, #000000, #191970)',
  },
};

// Module-specific particle behaviors
export interface ModuleEffectOptions {
  type: 'hero' | 'weather' | 'search' | 'bookmarks' | 'workspace';
  trigger?: 'mouseenter' | 'click' | 'hover';
  count?: number;
}

export const MODULE_EFFECTS: Record<ModuleEffectOptions['type'], ModuleEffectOptions> = {
  hero: {
    type: 'hero',
    trigger: 'mouseenter',
    count: 30,
  },
  weather: {
    type: 'weather',
    trigger: 'hover',
    count: 20,
  },
  search: {
    type: 'search',
    trigger: 'click',
    count: 40,
  },
  bookmarks: {
    type: 'bookmarks',
    trigger: 'click',
    count: 25,
  },
  workspace: {
    type: 'workspace',
    trigger: 'hover',
    count: 15,
  },
};
