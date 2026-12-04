export function codexProtectedWorkGlobs() {
  const example = 'example';
  // Codex deny rules override allow rules. Match every suffix except exactly “example”.
  const otherSuffixes = Array.from(example, (character, index) => {
    const prefix = example.slice(0, index);
    return [prefix, `${prefix}[!${character}]*`];
  }).flat();
  return [
    '**/.env',
    ...otherSuffixes.map(suffix => `**/.env.${suffix}`),
    `**/.env.${example}?*`,
    '**/*.pem',
    '**/*.key',
    '**/bots/*/private',
  ].flatMap(glob => [glob, `${glob}/**`]);
}

export function isProtectedWorkPath(file) {
  const parts = file.toLowerCase().split('/');
  return parts.some((part, index) =>
    part === '.env' || (part.startsWith('.env.') && part !== '.env.example') ||
    part.endsWith('.pem') || part.endsWith('.key') ||
    (part === 'private' && parts[index - 2] === 'bots'));
}
