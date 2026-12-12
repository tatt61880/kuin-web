all: node_modules/.package-lock.json
	npm run eslint
	npm run html-validate
	npm run stylelint

node_modules/.package-lock.json: package.json package-lock.json
	npm ci
