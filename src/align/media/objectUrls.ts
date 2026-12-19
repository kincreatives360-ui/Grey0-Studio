const urls = new Map<string, string>();

export function setUrl(id: string, url: string): void {
  urls.set(id, url);
}

export function getUrl(id: string): string | undefined {
  return urls.get(id);
}

export function clearUrls(): void {
  urls.clear();
}
