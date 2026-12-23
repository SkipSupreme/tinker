/** What a page is, in the words search engines read. https://schema.org */
import type { Course, CourseLesson, CourseModule } from './course';

const at = (path: string, site: URL) => new URL(path, site).href;
const free = { inLanguage: 'en', isAccessibleForFree: true };
const maker = (site: URL) => ({ '@type': 'Organization', name: 'Tinker', url: at('/', site), logo: at('/icon-512.png', site) });

/** Google takes the name it shows for a site from this one. */
export const aboutSite = (site: URL) => [{ '@type': 'WebSite', name: 'Tinker', url: at('/', site), inLanguage: 'en', publisher: maker(site) }];

export function aboutCourse(site: URL, course: Course): object[] {
  const minutes = course.lessons.reduce((sum, l) => sum + l.minutes, 0);
  return [
    {
      '@type': 'Course',
      name: course.title,
      description: course.summary,
      url: at('/lessons/', site),
      provider: maker(site),
      ...free,
      hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: `PT${Math.round(minutes / 60)}H` },
    },
  ];
}

export function aboutLesson(site: URL, course: Course, module: CourseModule, lesson: CourseLesson): object[] {
  const trail = [
    { name: course.title, path: '/lessons/' },
    { name: module.title, path: module.href },
    { name: lesson.title, path: lesson.href },
  ];
  return [
    {
      '@type': 'LearningResource',
      name: lesson.title,
      description: lesson.summary.replaceAll('`', ''),
      url: at(lesson.href, site),
      ...free,
      timeRequired: `PT${lesson.minutes}M`,
      teaches: lesson.concepts,
      isPartOf: { '@type': 'Course', name: course.title, url: at('/lessons/', site) },
    },
    { '@type': 'BreadcrumbList', itemListElement: trail.map(({ name, path }, i) => ({ '@type': 'ListItem', position: i + 1, name, item: at(path, site) })) },
  ];
}
