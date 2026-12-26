/**
 * Set when an account was just created on this phone, so the app asks once what the person wants
 * to do (book a worker or work as one) before opening the home tab. Memory only: a restart skips it.
 */
let justRegistered = false;

export const markJustRegistered = () => {
  justRegistered = true;
};

export const isJustRegistered = () => justRegistered;

export const clearJustRegistered = () => {
  justRegistered = false;
};
