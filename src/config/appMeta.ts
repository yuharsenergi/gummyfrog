export interface ReleaseNoteEntry {
  version: string;
  date: string;
  highlights: string[];
}

export interface FaqEntry {
  question: string;
  answer: string;
}

/**
 * Update these links with your own repository and developer profile.
 */
export const APP_META = {
  name: 'PUML Studio',
  monogram: 'P',
  version: '1.0.0',
  badge: 'Open source',
  description:
    'A browser-based offline PlantUML diagram editor, live previewer, and exporter.',
  developerName: 'PUML Studio Team',
  developerUrl: 'https://github.com/your-username',
  githubUrl: 'https://github.com/your-username/puml-studio',
  licenseName: 'Apache License 2.0',
  licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
};

export const RELEASE_NOTES: ReleaseNoteEntry[] = [
  {
    version: '1.0.0',
    date: '2026-12-25',
    highlights: [
      'Pure TypeScript offline PlantUML engine supporting Sequence, Activity, Class, ER, Component, Use Case, State, and MindMap diagrams.',
      'Collapsible Collections drawer with search, drag-and-drop organization, JSON export/import, and Samples browser.',
      'Automatic browser session cache and one-click Restore snapshot recovery.',
      'Standalone SVG and high-DPI PNG (1x / 2x / 3x) export plus local directory file load/save.',
      'Multi-stage Rocky Linux 9.2 Docker & Docker Compose packaging for air-gapped staging.',
    ],
  },
];

export const FAQ_ITEMS: FaqEntry[] = [
  {
    question: 'Does PUML Studio require internet or a Java PlantUML server?',
    answer:
      'No. Parsing, layout, SVG rendering, PNG export, and fonts are bundled locally inside the browser app.',
  },
  {
    question: 'Where are my collections and unsaved edits stored?',
    answer:
      'Everything is cached automatically in your browser localStorage and restored when you reopen the tab, unless browser cache/site data is cleared.',
  },
  {
    question: 'How do I back up or share collections with teammates?',
    answer:
      'Use the Import and Export buttons at the bottom of the Collections drawer to save or load portable JSON bundles.',
  },
  {
    question: 'How do I update the GitHub and developer links in this dialog?',
    answer:
      'Edit src/config/appMeta.ts and rebuild the app or Docker image.',
  },
];
