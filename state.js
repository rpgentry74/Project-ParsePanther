// state.js
function createInitialState() {
  return {
    rosterData: null,
    directPrerequisiteData: null,
    indirectPrerequisiteData: null,
    indirectParseFailed: false,
  };
}

let state = createInitialState();

export function resetState() {
  state = createInitialState();
}

export function getState() {
  return { ...state };
}

export function setState(newState) {
  state = { ...state, ...newState };
}

export function setRosterData(data) {
  state.rosterData = data;
}

export function setDirectPrerequisiteData(data) {
  state.directPrerequisiteData = data;
}

export function setIndirectPrerequisiteData(data) {
  state.indirectPrerequisiteData = data;
  if (data) {
    state.indirectParseFailed = false;
  }
}

export function setIndirectParseFailed(failed) {
  state.indirectParseFailed = Boolean(failed);
}
