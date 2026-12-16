import { MediaLibrary, type MediaApi } from '@msf/blocks';
import type { ShellPanel } from './shell-layout';

const MediaIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.5" />
    <path d="m21 16-5-5-8 9" />
  </svg>
);

/** The Media tab of the left rail: the files of the site and the shared pictures, with upload and delete for the site's own. */
export function mediaPanel(api: MediaApi): ShellPanel {
  return {
    name: 'media',
    label: 'Media',
    icon: MediaIcon,
    render: () => (
      <div className="msf-shell__media" data-media-panel>
        <MediaLibrary api={api} />
      </div>
    ),
  };
}
