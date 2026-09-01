export const unsplash = (photoId: string) =>
  `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=1200&q=80`;

export const youtube = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export const tutorialspoint = (path: string) =>
  `https://www.tutorialspoint.com/${path}`;

export const daysFromNow = (offset: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date;
};
