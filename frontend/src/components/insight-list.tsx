import { CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import type { Insight } from '@/lib/types';

const TONES = {
  good: { icon: CheckCircle2, colour: 'text-good', label: 'On track' },
  info: { icon: Info, colour: 'text-electric', label: 'Note' },
  attention: { icon: TriangleAlert, colour: 'text-warn', label: 'Needs attention' },
};

export function InsightList({ items }: { items: Insight[] }) {
  return (
    <ul className="space-y-4">
      {items.map((insight, index) => {
        const tone = TONES[insight.tone];
        return (
          <li key={`${insight.title}-${index}`} className="flex gap-3">
            <tone.icon className={`mt-0.5 size-5 shrink-0 ${tone.colour}`} aria-label={tone.label} />
            <div>
              <p className="text-sm font-semibold">{insight.title}</p>
              <p className="text-sm text-muted">{insight.detail}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
