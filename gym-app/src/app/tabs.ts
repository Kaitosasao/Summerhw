/** The five main tabs, and which parts of the app belong to each. */
export const TABS = [
  { id: 'today', name: 'Today', to: '/', sections: ['', 'settings'] },
  { id: 'routines', name: 'Routines', to: '/routines', sections: ['routines', 'programs', 'exercises'] },
  { id: 'history', name: 'History', to: '/history', sections: ['history'] },
  { id: 'progress', name: 'Progress', to: '/progress', sections: ['progress'] },
  { id: 'body', name: 'Body', to: '/body', sections: ['body', 'rehab', 'health'] },
] as const;
