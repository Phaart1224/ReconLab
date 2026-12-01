export const SessionMode = {
  LOADING: 'loading',
  MENU: 'menu',
  READY: 'ready',
  PLAY: 'play',
  TERMINAL: 'terminal',
  PAUSE: 'pause',
  VIEWER: 'viewer',
  ERROR: 'error',
};

export const WorldMode = {
  REALITY: 'reality',
  DIGITAL: 'digital',
};

export class GameSession {
  mode = SessionMode.LOADING;
  worldMode = WorldMode.REALITY;
  viewerReturnMode = SessionMode.MENU;

  get canStart() {
    return this.mode === SessionMode.MENU || this.mode === SessionMode.READY || this.mode === SessionMode.PAUSE;
  }

  restart(digitalOnly = false, mode = SessionMode.MENU) {
    this.mode = mode;
    this.worldMode = digitalOnly ? WorldMode.DIGITAL : WorldMode.REALITY;
  }

  beginLoading() {
    this.mode = SessionMode.LOADING;
  }

  failLoading() {
    this.mode = SessionMode.ERROR;
  }

  beginPlay() {
    if (!this.canStart) return false;
    this.mode = SessionMode.PLAY;
    return true;
  }

  pause() {
    if (this.mode === SessionMode.PLAY) this.mode = SessionMode.PAUSE;
  }

  openViewer() {
    this.viewerReturnMode = this.canStart ? this.mode : SessionMode.PAUSE;
    this.mode = SessionMode.VIEWER;
  }

  closeViewer() {
    this.mode = this.viewerReturnMode;
  }

  toggleWorld() {
    this.worldMode = this.worldMode === WorldMode.REALITY ? WorldMode.DIGITAL : WorldMode.REALITY;
  }
}
