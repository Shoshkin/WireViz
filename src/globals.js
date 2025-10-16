import Manager from "./classes/Manager";

export const manager = new Manager();

// Track if auto-load from URL parameter has been attempted
// Persists across component remounts but resets on page refresh
export let autoLoadAttempted = false;
export const markAutoLoadAttempted = () => { autoLoadAttempted = true; };
