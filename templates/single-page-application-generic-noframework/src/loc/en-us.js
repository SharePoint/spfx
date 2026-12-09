define([], function () {
  return {
    Title: "<%- JSON.stringify(componentName.toString()).slice(1, -1).replace(/'/g, '\\u0027') %>",
    Description:
      "<%- JSON.stringify(componentDescription.toString()).slice(1, -1).replace(/'/g, '\\u0027') %>",
    WelcomeLabel: 'Welcome to your single-page application.'
  };
});
