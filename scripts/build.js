const path = require('node:path');
const { spawn } = require('node:child_process');
const esbuild = require('esbuild');

const watch = process.argv.includes('--watch');
const builds = [
    {
        entryPoints: ['frontend/render.jsx'],
        outfile: 'dist/render.cjs',
        platform: 'node',
        packages: 'external'
    },
    {
        entryPoints: ['frontend/client.jsx'],
        outfile: 'dist/cancellation.js',
        platform: 'browser',
        minify: true
    }
].map(options => ({
    absWorkingDir: path.join(__dirname, '..'),
    bundle: true,
    jsx: 'automatic',
    sourcemap: false,
    ...options
}));

async function main() {
    if (!watch) {
        await Promise.all(builds.map(options => esbuild.build(options)));
        return;
    }

    const contexts = await Promise.all(builds.map(options => esbuild.context(options)));
    try {
        await Promise.all(contexts.map(context => context.rebuild()));
        await Promise.all(contexts.map(context => context.watch()));
    } catch (error) {
        await Promise.all(contexts.map(context => context.dispose()));
        throw error;
    }

    const server = spawn(process.execPath, ['--watch', 'server.js'], {
        cwd: builds[0].absWorkingDir,
        env: { ...process.env, NODE_ENV: 'development' },
        stdio: 'inherit'
    });
    server.once('exit', async (code) => {
        await Promise.all(contexts.map(context => context.dispose()));
        process.exitCode = code ?? 1;
    });
    for (const signal of ['SIGINT', 'SIGTERM']) {
        process.once(signal, () => server.kill());
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
