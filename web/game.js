export const SessionMode = {
  LOADING: 'loading',
  MENU: 'menu',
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
    return this.mode === SessionMode.MENU || this.mode === SessionMode.PAUSE;
  }

  restart(digitalOnly = false) {
    this.mode = SessionMode.MENU;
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
    this.viewerReturnMode = this.mode === SessionMode.MENU ? SessionMode.MENU : SessionMode.PAUSE;
    this.mode = SessionMode.VIEWER;
  }

  closeViewer() {
    this.mode = this.viewerReturnMode;
  }

  toggleWorld() {
    this.worldMode = this.worldMode === WorldMode.REALITY ? WorldMode.DIGITAL : WorldMode.REALITY;
  }
}
