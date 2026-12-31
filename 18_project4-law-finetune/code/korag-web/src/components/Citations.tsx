import type { Source } from "../api/types";

/** 출처 한 줄 (같은 PDF · 같은 쪽 묶음은 한 번만) */
interface SourceItem {
  key: string;
  source: string;
  pagesText: string;
}

interface CitationsProps {
  sources: Source[];
}

/** 쪽 목록 → "3쪽" · "3–4쪽" · "3, 5쪽". pages 가 비어 있으면 page 한 쪽으로 본다 (계약) */
export function pagesTextOf({ page, pages }: Pick<Source, "page" | "pages">): string {
  const all = [...new Set(pages.length > 0 ? pages : [page])].sort((a, b) => a - b);
  const first = all[0] ?? page;
  const last = all.at(-1) ?? page;
  const isRun = all.every((p, i) => p === first + i);
  if (all.length === 1) {
    return `${first}쪽`;
  }
  return isRun ? `${first}–${last}쪽` : `${all.join(", ")}쪽`;
}

function uniqueItems(sources: Source[]): SourceItem[] {
  const seen = new Map<string, SourceItem>();
  for (const s of sources) {
    const pagesText = pagesTextOf(s);
    const key = `${s.source}#${pagesText}`;
    if (!seen.has(key)) {
      seen.set(key, { key, source: s.source, pagesText });
    }
  }
  return [...seen.values()];
}

/** 출처 목록: "PDF 파일명 · n쪽" 꼴. chunk_id 는 보여 주지 않는다 */
export function Citations({ sources }: CitationsProps) {
  const items = uniqueItems(sources);
  if (items.length === 0) {
    return <p className="text-zinc-500">출처 없음</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {items.map(({ key, source, pagesText }) => (
        <li
          key={key}
          className="w-fit max-w-full rounded-md border border-zinc-200 px-2 py-0.5 text-xs break-all text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
        >
          {source} · {pagesText}
        </li>
      ))}
    </ul>
  );
}
