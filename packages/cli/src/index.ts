const nodeVersion = parseInt(process.versions.node.split('.')[0], 10);
if (nodeVersion < 22) {
  console.error(`TAC requires Node.js >= 22. You have ${process.version}.`);
  process.exit(1);
}

console.log('TAC CLI v0.1.0');
