import {filePresentation} from './file-presentations';
import {audioNoteData} from './audio-notes';
import {isJournalPath} from './journal';

export type KeyTabScope = {area:'general';section:'files'|'wiki'|'lists'|'journal'|'audio'|'tasks'} | {area:'project';project:string;section:'files'|'wiki'|'lists'|'audio'|'tasks'};

/** Matches the workspace collection predicates, not folder names alone. */
export function classifyKeyTab(path:string, content:string):KeyTabScope {
 const parts=path.split('/');
 const project=parts[0]==='Projects' && parts.length>=3?parts[1]:undefined;
 const wiki=/^(?:Projects\/[^/]+\/)?Wiki\/.+\.md$/.test(path);
 const presentation=filePresentation(content);
 const section=wiki?'wiki':!project&&isJournalPath(path)?'journal':presentation==='list'?'lists':audioNoteData(content)?'audio':!project&&presentation==='tasks'?'tasks':'files';
 return project?{area:'project',project,section:section==='journal'?'files':section}:{area:'general',section};
}
