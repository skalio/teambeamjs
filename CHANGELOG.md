# Changelog

All notable changes to teambeamjs, newest first. Versions follow [Semantic Versioning](https://semver.org).

## 2.0.0 - unreleased

Moves to the skp-server API v2, adds drop transfers and makes `teambeamjs` fit for scripts.

- new `drop` command: upload files and get a download link to share yourself
- uploads run in resumable chunks and are cancelled cleanly on errors or <kbd>Ctrl</kbd> + <kbd>C</kbd>
- logs in again with the stored credentials when the login has expired, and watch loops carry on after a failed run
- every command shows its steps in a frame; in a terminal the result is shown in the frame's closing line
- the result goes to stdout, everything else to stderr; without a terminal, missing values stop the command instead of waiting for input
- `--use-filename` creates safe and unique file names
- the config file is readable only by its owner
- `init` suggests https://account.teambeam.de as the host

### Breaking changes

- requires Node.js 22 or later
- `download` prints the folder of each downloaded transfer on stdout
- `upload` prints every recipient's address and link on stdout, separated by a tab
- `download` no longer downloads your own drop transfers unless `--include-sent` is set
- `transfer.json` holds the transfer in its API v2 form

## 1.0.1 - 2025-11-04

Fixed downloading of password-protected transfers.

## 1.0.0 - 2025-05-26

Reimplemented the entire tool from scratch using modern TypeScript to support the next generation of the TeamBeam platform.

### Breaking changes

- removed support for the legacy TeamBeam platform
- replaced copy command flag `-d`/`--drive` with `-f`/`--folder`
- removed `--config` option to all commands
- changed config file location and schema

## 0.3.1 - 2022-07-05

Files are now uploaded sequentially - one upload waiting before the next starts in order to prevent RateLimitExceptions. Lifting versions of dependencies.

## 0.3.0 - 2022-03-02

Adding new feature to copy received transfers to a drive folder. Interval actions now re-login on lost user sesion. Lifting versions of dependencies.

## 0.2.4 - 2019-06-20

Fixing issue with zipping folders prior to uploading. Lifting versions of dependencies.

## 0.2.3 - 2018-12-21

Fixing issue where uploads without content-length were rejected.

## 0.2.2 - 2018-07-24

Fixing issue where files without name extension could not be uploaded. Fixed download of already downloaded transfers.

## 0.2.1 - 2017-10-26

Fixing issue with number as transfer passphrase. Better temp folder support

## 0.2.0 - 2017-10-26

Fixing special characters issue. Proxy Support. Support for uploading directories. Quiet output flag. Support for IDN domains in E-Mail addresses.

## 0.1.3 - 2016-03-23

Fixing download; adding progress information when `--verbose`

## 0.1.2 - 2016-03-08

Adds support for download-intervals

## 0.1.1 - 2016-02-23

Adds support for transfer passwords

## 0.1.0 - 2016-01-26

Initial Release
