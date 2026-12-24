const path = require( 'node:path' );
const DependencyExtractionWebpackPlugin = require( '@wordpress/dependency-extraction-webpack-plugin' );
const MiniCssExtractPlugin = require( 'mini-css-extract-plugin' );
module.exports = {
	entry: {
		// New typed admin app (see docs/ARCHITECTURE.md). Self-contained; it imports nothing from the recovered app.
		'admin-app': path.resolve( __dirname, 'assets/src/app/main.tsx' ),
		'admin-app-dashboard': path.resolve(
			__dirname,
			'assets/src/app/dashboard/main.tsx'
		),
		// Publishes window.ohmylms.extensions before extension scripts and the app load.
		'admin-app-extensions': path.resolve(
			__dirname,
			'assets/src/app/extensions/host-entry.ts'
		),
		// The signup form's React fields; enqueued only where the form renders.
		'admin-app-registration': path.resolve(
			__dirname,
			'assets/src/app/extensions/registration-entry.ts'
		),
		// The student's Kids map, drawn with the same components as the course editor's.
		'kids-map': path.resolve(
			__dirname,
			'assets/src/app/learner/kids-map.tsx'
		),
		'math-runtime': path.resolve(
			__dirname,
			'assets/src/features/math/runtime.mjs'
		),
		'native-lesson-editor': path.resolve(
			__dirname,
			'assets/src/features/learning/NativeLessonSettings.jsx'
		),
		'quiz-player-block': path.resolve(
			__dirname,
			'assets/src/blocks/quiz-player/index.jsx'
		),
		'browse-subjects-block': path.resolve(
			__dirname,
			'assets/src/blocks/browse-subjects/index.jsx'
		),
		'question-player-block': path.resolve(
			__dirname,
			'assets/src/blocks/question-player/index.jsx'
		),
		'interactive-activity-block': path.resolve(
			__dirname,
			'assets/src/blocks/interactive-activity/index.jsx'
		),
		'interactive-activity-view': path.resolve(
			__dirname,
			'assets/src/blocks/interactive-activity/view.mjs'
		),
	},
	output: {
		path: path.resolve( __dirname, 'build/sdk' ),
		filename: '[name].js',
		chunkFilename: 'chunks/[name].[contenthash:12].js',
		publicPath: 'auto',
		uniqueName: 'ohmylmsExtensionSdk',
		clean: true,
	},
	devtool: 'source-map',
	optimization: {
		splitChunks: {
			cacheGroups: {
				// Shared admin components (ui/ListTable, app/components) load once instead of in every screen chunk.
				adminAppUi: {
					test: /[\\/]assets[\\/]src[\\/](ui|app[\\/]components)[\\/]/,
					name: 'admin-app-ui',
					chunks: 'async',
					minChunks: 2,
					minSize: 0,
					priority: 10,
					reuseExistingChunk: true,
				},
				// Folders and tags shared by the five Content Bank lists, kept out of whichever list loads first.
				adminAppContentBank: {
					test: /[\\/]assets[\\/]src[\\/]app[\\/]features[\\/]content-bank[\\/]/,
					name: 'admin-app-content-bank',
					chunks: 'async',
					minChunks: 2,
					minSize: 0,
					priority: 20,
					reuseExistingChunk: true,
				},
			},
		},
	},
	resolve: {
		extensions: [ '.js', '.jsx', '.mjs', '.ts', '.tsx' ],
	},
	module: {
		rules: [
			{
				// Typed admin app: TypeScript and the automatic JSX runtime (react/jsx-runtime is a WordPress external).
				test: /\.tsx?$/,
				include: path.resolve( __dirname, 'assets/src/app' ),
				use: {
					loader: 'babel-loader',
					options: {
						presets: [
							'@babel/preset-typescript',
							[ '@babel/preset-react', { runtime: 'automatic' } ],
						],
					},
				},
			},
			{
				// The admin app's stylesheet is extracted to build/sdk/admin-app.css.
				test: /\.css$/,
				include: path.resolve( __dirname, 'assets/src/app' ),
				use: [ MiniCssExtractPlugin.loader, 'css-loader' ],
			},
			{
				test: /\.[cm]?jsx?$/,
				exclude: /node_modules/,
				use: {
					loader: 'babel-loader',
					options: {
						presets: [
							[
								'@babel/preset-react',
								{ runtime: 'classic', pragma: 'createElement' },
							],
						],
					},
				},
			},
		],
	},
	plugins: [
		new MiniCssExtractPlugin( {
			filename: '[name].css',
			chunkFilename: 'chunks/[name].[contenthash:12].css',
		} ),
		new DependencyExtractionWebpackPlugin( {
			// MathLive registers the global <math-field> element, so only math-runtime bundles it;
			// other entries import `ohmylms/mathlive` and depend on its script handle.
			requestToExternal: ( request ) =>
				( {
					jsxgraph: 'JXG',
					'ohmylms/mathlive': [ 'OhMyLMSMath', 'MathLive' ],
				} )[ request ],
			requestToHandle: ( request ) =>
				( {
					jsxgraph: 'ohmylms-jsxgraph',
					'ohmylms/mathlive': 'ohmylms-mathlive',
				} )[ request ],
		} ),
	],
};
