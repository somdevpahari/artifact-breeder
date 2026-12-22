/** Deterministic nicknames for mechanisms, derived from the genome. Purely cosmetic. */
import type { Genome } from '../core/genome';

const ADJECTIVES = ['Brass', 'Crooked', 'Patient', 'Lopsided', 'Restless', 'Hollow', 'Stubborn', 'Nimble', 'Gaunt', 'Twin', 'Slack', 'Brisk', 'Leaning', 'Quiet', 'Odd', 'Wiry'];
const NOUNS = ['Strider', 'Shuffler', 'Lurcher', 'Scuttler', 'Hobbler', 'Loper', 'Dragger', 'Rocker', 'Paddler', 'Vaulter', 'Creeper', 'Skater', 'Tumbler', 'Wader', 'Prancer', 'Crank'];

export function nickname(genome: Genome): string {
  const text = JSON.stringify(genome);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash >>>= 0;
  return `${ADJECTIVES[hash % ADJECTIVES.length]} ${NOUNS[(hash >>> 8) % NOUNS.length]}`;
}
