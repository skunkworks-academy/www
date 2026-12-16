/** Publication metadata for the existing www-owned formative course preview. */
export const COURSE_ORIGIN = 'https://www.skunkworksacademy.com';
export const COURSE_PATH = '/courses/website-hosting-investigation/';
export const COURSE_ID = 'WEB-INF-101';
export const COURSE_TITLE = 'Website Infrastructure Essentials: DNS, Hosting and HTTP';
export const COURSE_SESSION_STORAGE_KEY = 'swa-hosting-progress-v1';
export const COURSE_STYLE_PATH = COURSE_PATH + 'course.css';
export const COURSE_SCRIPT_PATH = COURSE_PATH + 'course.js';
export const COURSE_ROUTES = Object.freeze([
  {path: COURSE_PATH, title: COURSE_TITLE + ' | Skunkworks Academy'},
  {path: COURSE_PATH + 'module-01-web-delivery/', title: 'Follow a web request | WEB-INF-101 | Skunkworks Academy'},
  {path: COURSE_PATH + 'module-02-response-headers/', title: 'Inspect the response | WEB-INF-101 | Skunkworks Academy'},
  {path: COURSE_PATH + 'module-03-dns-network/', title: 'Resolve the address and network | WEB-INF-101 | Skunkworks Academy'},
  {path: COURSE_PATH + 'module-04-report-conclusions/', title: 'Build an evidence-based conclusion | WEB-INF-101 | Skunkworks Academy'},
].map(Object.freeze));
export const COURSE_PREVIEW_NOTICE = 'Progress stays in this browser session. Learners are not authenticated; evidence is not independently verified or synced to the learner portal.';

export function courseHeading(route) {
  return route.path === COURSE_PATH ? COURSE_TITLE : route.title.split(' | ')[0];
}
