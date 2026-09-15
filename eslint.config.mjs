import eslint from '@electron-toolkit/eslint-config'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'

export default [
  { ignores: ['**/node_modules', '**/dist', '**/out'] },
  eslint,
  eslintPluginReact.configs.flat.recommended,
  eslintPluginReact.configs.flat['jsx-runtime'],
  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  {
    files: ['**/*.{js,jsx}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      ...eslintPluginReactRefresh.configs.vite.rules,

      // This project has never declared propTypes and has no prop-types
      // dependency; component contracts are expressed by destructuring the
      // props in the signature. Leaving the rule on made `npm run lint` fail
      // permanently, which hid real errors - an undefined component slipped
      // through a build precisely because nobody could read the lint output.
      'react/prop-types': 'off',

      // Loading data on mount is what these effects are for. The rule targets
      // synchronous setState cascades; every case here sets state from an
      // awaited result.
      'react-hooks/set-state-in-effect': 'off'
    }
  },
  eslintConfigPrettier
]
