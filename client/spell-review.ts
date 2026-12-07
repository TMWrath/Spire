export type SpellingOccurrence={start:number;end:number;word:string};
/** Positions are UTF-16 offsets, as used by JavaScript strings and browser editors. */
export function applySpellingSuggestion(text:string, finding:SpellingOccurrence, replacement:string):string|null {
 if (!Number.isInteger(finding.start)||!Number.isInteger(finding.end)||finding.start<0||finding.end<finding.start||text.slice(finding.start,finding.end)!==finding.word) return null;
 return text.slice(0,finding.start)+replacement+text.slice(finding.end);
}
