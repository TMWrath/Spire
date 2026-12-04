export function homeGreeting(username: string | undefined, now = new Date()): string {
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const name = username?.trim();
  return name ? `${greeting}, ${name}.` : `${greeting}.`;
}
