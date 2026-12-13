/** Pure city-life rules: who is out, doing what, when; rain shelter; personal reactions. */
import { mulberry32 } from './weather-model.js';

export const ROLES = Object.freeze({
  worker:   { speed: [1.25, 1.55], shirts: [[0.2, 0.3, 0.55], [0.55, 0.55, 0.6], [0.15, 0.35, 0.3]] },
  shopper:  { speed: [0.95, 1.25], shirts: [[0.7, 0.35, 0.15], [0.6, 0.2, 0.35], [0.8, 0.7, 0.2]] },
  student:  { speed: [1.3, 1.7],  shirts: [[0.9, 0.9, 0.92], [0.25, 0.45, 0.75]] },
  vendor:   { speed: [0.7, 1.0],  shirts: [[0.2, 0.5, 0.25], [0.65, 0.3, 0.1]] },
  elder:    { speed: [0.7, 0.95], shirts: [[0.45, 0.4, 0.3], [0.5, 0.25, 0.35]] },
  courier:  { speed: [1.6, 2.0],  shirts: [[0.1, 0.5, 0.5], [0.85, 0.5, 0.1]] }
});

/** Fraction of the maximum pedestrian population that is outside at an hour. */
export function populationFactor(hour) {
  const h = ((hour % 24) + 24) % 24;
  const anchors = [[0, 0.08], [4, 0.06], [6, 0.35], [8, 0.95], [11, 0.6], [13, 0.8], [15, 0.6], [17.5, 0.95], [20, 0.55], [22, 0.25], [24, 0.08]];
  for (let i = 1; i < anchors.length; i++) {
    if (h <= anchors[i][0]) { const [h0, v0] = anchors[i - 1], [h1, v1] = anchors[i]; return v0 + (v1 - v0) * (h - h0) / (h1 - h0); }
  }
  return 0.08;
}

/** Roadside traders are only out in business hours; students walk at school times. */
export function roleWeights(hour) {
  const h = ((hour % 24) + 24) % 24;
  return {
    worker: h >= 6 && h < 9.5 || h >= 16.5 && h < 19.5 ? 4 : 1.5,
    shopper: h >= 9 && h < 18 ? 3 : 0.4,
    student: h >= 6.5 && h < 8.5 || h >= 13.5 && h < 15.5 ? 3 : 0.2,
    vendor: h >= 7 && h < 21 ? 1.6 : 0,
    elder: h >= 6 && h < 11 || h >= 16 && h < 19 ? 1.2 : 0.2,
    courier: h >= 8 && h < 20 ? 1 : 0.2
  };
}

export function pickRole(hour, rng) {
  const weights = roleWeights(hour);
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (const [role, weight] of Object.entries(weights)) { roll -= weight; if (roll <= 0) return role; }
  return 'worker';
}

/** Next thing a walker does when it reaches a decision point. */
export function chooseActivity({ role, hour, rain = 0, rng, nearStop = false, nearShop = false }) {
  if (rain > 0.35) {
    const hurry = role === 'worker' || role === 'courier' || role === 'student';
    return rng() < (hurry ? 0.35 : 0.8) ? 'shelter' : 'walk';
  }
  const roll = rng();
  if (nearStop && roll < 0.35) return 'wait-stop';
  if (nearShop && role === 'shopper' && roll < 0.45) return 'browse';
  if (role === 'vendor') return roll < 0.7 ? 'stand' : 'walk';
  if (roll < 0.12) return 'chat';
  if (roll < 0.2) return 'stand';
  return 'walk';
}

export function activityDuration(activity, rng) {
  const spans = { 'wait-stop': [12, 30], browse: [6, 16], chat: [8, 20], stand: [5, 14], shelter: [20, 60], walk: [10, 30], startle: [1.2, 2] };
  const [a, b] = spans[activity] || [5, 10];
  return a + (b - a) * rng();
}

export const PERSONALITIES = Object.freeze(['calm', 'nervous', 'curious', 'bold']);

/** Different people react differently to the same event. */
export function reactionFor({ event, distance, personality = 'calm', rng = Math.random }) {
  const roll = rng();
  if (event === 'horn') {
    if (distance > 30) return 'ignore';
    if (personality === 'nervous') return 'startle';
    if (personality === 'curious') return 'look';
    return roll < 0.4 ? 'look' : 'ignore';
  }
  if (event === 'vehicle-close') return distance < 3.2 ? 'step-back' : personality === 'bold' ? 'ignore' : 'look';
  if (event === 'collision') return distance < 25 ? (personality === 'bold' ? 'look' : 'flee') : 'look';
  if (event === 'player-near') return personality === 'curious' ? 'look' : personality === 'nervous' && distance < 3 ? 'step-back' : 'ignore';
  if (event === 'gadget') return distance < 12 ? (personality === 'curious' ? 'look' : roll < 0.3 ? 'look' : 'ignore') : 'ignore';
  if (event === 'weather-change') return 'hurry';
  return 'ignore';
}

export function makeLifeRng(seed = 4242) { return mulberry32(seed); }
