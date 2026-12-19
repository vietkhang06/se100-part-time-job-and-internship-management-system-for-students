// A list response and all its preview requests share the same generation.
export class CvLoadVersion {
  private current = 0;

  begin() {
    const version = ++this.current;
    return () => version === this.current;
  }

  invalidate() {
    this.current++;
  }
}
