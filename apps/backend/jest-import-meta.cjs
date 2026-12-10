module.exports = ({ types }) => ({
  visitor: {
    MetaProperty(path) {
      if (path.node.meta.name !== 'import' || path.node.property.name !== 'meta') {
        return;
      }

      if (path.parentPath.isMemberExpression() && path.parentPath.node.property?.name === 'url') {
        path.parentPath.replaceWith(types.identifier('__filename'));
        return;
      }

      path.replaceWith(types.identifier('__filename'));
    },
  },
});
