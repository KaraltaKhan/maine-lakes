/* A short, wide screen, where the details are a column beside the map. The CSS uses the same condition. */
export const SIDEWAYS = '(max-width:1024px) and (max-height:610px) and (orientation:landscape)';
export const sideways = () => typeof matchMedia === 'function' && matchMedia(SIDEWAYS).matches;
