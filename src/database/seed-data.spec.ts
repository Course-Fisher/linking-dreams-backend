import { BANNERS, CATEGORIES, COURSES, INSTRUCTORS, STUDENTS } from './seed-data';

describe('seed data fixtures', () => {
  it('has 5 categories with unique slugs', () => {
    expect(CATEGORIES).toHaveLength(5);
    expect(new Set(CATEGORIES.map((c) => c.slug)).size).toBe(5);
  });

  it('has 3 instructors and 5 students with unique emails', () => {
    expect(INSTRUCTORS).toHaveLength(3);
    expect(STUDENTS).toHaveLength(5);
    const allEmails = [...INSTRUCTORS, ...STUDENTS].map((p) => p.email);
    expect(new Set(allEmails).size).toBe(allEmails.length);
  });

  it('has 6 courses, each referencing a known category and instructor', () => {
    expect(COURSES).toHaveLength(6);
    const categorySlugs = new Set(CATEGORIES.map((c) => c.slug));
    const instructorEmails = new Set(INSTRUCTORS.map((i) => i.email));
    for (const course of COURSES) {
      expect(categorySlugs.has(course.categorySlug)).toBe(true);
      expect(instructorEmails.has(course.instructorEmail)).toBe(true);
      expect(course.sections.length).toBeGreaterThanOrEqual(2);
      for (const section of course.sections) {
        expect(section.lessons.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('has unique course slugs and unique section/lesson slugs within each course', () => {
    expect(new Set(COURSES.map((c) => c.slug)).size).toBe(COURSES.length);
    for (const course of COURSES) {
      expect(new Set(course.sections.map((s) => s.slug)).size).toBe(
        course.sections.length,
      );
      for (const section of course.sections) {
        expect(new Set(section.lessons.map((l) => l.slug)).size).toBe(
          section.lessons.length,
        );
      }
    }
  });

  it('has 3 published banners', () => {
    expect(BANNERS).toHaveLength(3);
    expect(BANNERS.every((b) => b.isPublished)).toBe(true);
  });
});
