
const attempt = (fn) => {
  try {
    return fn();
  } catch (e) {
    return e.name;
  }
};
