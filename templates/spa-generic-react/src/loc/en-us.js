<% const description = componentDescription; -%>
define([], function () {
  return {
    Title: <%- JSON.stringify(componentName.toString()) %>,
    Description: <%- JSON.stringify(description.toString()) %>,
    WelcomeLabel: 'Welcome to your single-page application.'
  };
});
