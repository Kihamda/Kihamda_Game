const { minify } = require('terser');

async function main() {
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) input += chunk;
  const files = JSON.parse(input);
  const output = {};
  for (const [name, source] of Object.entries(files)) {
    try {
      const result = await minify(source, { compress: false, mangle: false });
      output[name] = result.code;
    } catch (error) {
      throw new Error(`Cannot minify ${name}: ${error.message}`, { cause: error });
    }
  }
  process.stdout.write(JSON.stringify(output));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
