import Image from 'next/image';
import { Landmark, Hash, FileText, Target, Crosshair } from 'lucide-react';
import type { Entity, Kind } from '@/lib/catalog';

export const labels = {
  agency: 'Agencies',
  topic: 'Topics',
  strategy: 'Strategies',
  goal: 'Goals',
  objective: 'Objectives',
};
export const kinds = Object.keys(labels) as Kind[];
const symbols = {
  agency: Landmark,
  topic: Hash,
  strategy: FileText,
  goal: Target,
  objective: Crosshair,
};
// Only request bundled artwork. New topics from the catalog can have arbitrary IDs.
const illustrated = new Set([
  'topic-technology',
  'topic-workforce',
  'topic-service-delivery',
  'topic-cybersecurity',
  'topic-stewardship',
  'topic-health',
  'topic-infrastructure',
  'topic-security',
  'topic-efficiency',
  'topic-education',
  'topic-environment',
  'topic-veterans',
]);
export function TopicArt({ entity }: { entity: Entity }) {
  if (!illustrated.has(entity.id)) return <Hash aria-hidden="true" className="art" />;
  return (
    <Image
      className="art"
      src={'/art/' + entity.id.slice(6) + '.png'}
      alt=""
      width={110}
      height={90}
      unoptimized
    />
  );
}
export function SymbolIcon({ entity: e }: { entity: Entity }) {
  const Icon = symbols[e.kind];
  return (
    <span className={'symbol symbol-' + e.kind}>
      {e.kind === 'topic' ? <TopicArt entity={e} /> : <Icon size={23} />}
    </span>
  );
}
export function dateLabel(date: string) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
