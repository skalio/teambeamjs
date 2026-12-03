# teambeamjs

CLI for the TeamBeam service

## Getting Started

Install the commandline tool via

```console
npm install -g teambeamjs
```

A global installation is recommended. Depending on your environment, you may need to execute this with superuser privileges. `teambeamjs` requires Node.js 22 or later.

A valid TeamBeam account is required to use `teambeamjs`. You can create one for free at [account.teambeam.de](https://account.teambeam.de/).

## Commands

The command line interface is available via the `teambeamjs` command. You can get a list of all available commands by running:

```console
$ teambeamjs --help
Usage: teambeamjs [options] [command]

TeamBeam CLI

Options:
  -V, --version                output the version number
  -h, --help                   display help for command

Commands:
  init [options]               Initialize configuration for teambeamjs
  upload [options] <files...>  Send a transfer
  drop [options] <files...>    Upload files and get a download link to share yourself
  download [options]           Download transfers from your inbox
  copy [options]               Copy transfers from your inbox to an archive folder
```

You can get more information about each command by using it with the `--help` flag.

### `init`

Once installed an initial configuration of `teambeamjs` is required by running this command:

```console
$ teambeamjs init
✔ API Host: https://account.teambeam.de
✔ Email: bob@example.org
✔ Password: *******

┌ Login at https://account.teambeam.de
│
◆ Logged in as bob@example.org
◆ Saved the config at ~/Library/Preferences/teambeamjs-nodejs/config.json
│
└ Done!
```

If your account is protected by multi-factor authentication (MFA), you will also be prompted to enter your OTP secret. This is a short string used to generate time-based one-time passwords (TOTP), which can typically be found or exported from your authenticator app (such as Google Authenticator, 1Password, or similar). The secret is also briefly shown during the initial MFA setup in the TeamBeam web app and can be copied from there.

You can then use all available commands.

### `upload`

You can send a TeamBeam transfer by using the `upload` command. The command requires some options that can either be passed via flags or interactively. You can specify the files and folders to upload
as arguments. The command will automatically zip folders before uploading.

```console
$ teambeamjs upload --to alice@example.com --message "Hello Alice, have a look at these pictures and videos. Aren't they gorgeous? Cheers, Bob" ./videos/ DSC01472.jpg DSC01473.jpg
✔ Subject: Pics from yesterday
✔ TTL: 14 days

┌ Transfer to alice@example.com
│
◆ Created zip file for './videos/'
◆ Created reservation
◆ File videos.zip   |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
◆ File DSC01472.jpg |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
◆ File DSC01473.jpg |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
│
└ Sent to alice@example.com: https://account.teambeam.de/transfer/get/2kfqnlw7td5199oextpglgte92k57xknlldg1lp8
```

Every recipient gets their own link. When the output is piped or captured, one line per recipient is printed to
stdout: the email address and the link, separated by a tab. `cut -f2` keeps only the links:

```console
$ teambeamjs upload --to alice@example.com --to bob@example.com --subject "Pics" --message "" photo.jpg | cut -f2
https://account.teambeam.de/transfer/get/2kfqnlw7td5199oextpglgte92k57xknlldg1lp8
https://account.teambeam.de/transfer/get/9xq2mvn4ke7c1hzoa0tw
```

Or you can download transfers:

```console
$ teambeamjs download --include-sent --use-filename
✔ Found 2 transfers

┌ Transfer 2kfqnlw7td5199oextpglgte92k57xknlldg1lp8
│
◆ File DSC01472.jpg |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
◆ File DSC01473.jpg |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
│
└ Saved to ~/Downloads/transfers/2kfqnlw7td5199oextpglgte92k57xknlldg1lp8

┌ Transfer 219wfpzuy5iozoyoe3yyraug3xi2r6ab0vbposct
│
◆ File DSC01540.jpg |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
◆ File DSC01541.jpg |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
│
└ Saved to ~/Downloads/transfers/219wfpzuy5iozoyoe3yyraug3xi2r6ab0vbposct
```

### `drop`

A drop transfer has no recipients, subject or message. TeamBeam does not notify anyone; instead you get a download link to share yourself. Folders are zipped before uploading, just like with `upload`.

```console
$ teambeamjs drop report.pdf ./photos/

┌ Drop transfer
│
◆ Created zip file for './photos/'
◆ Created reservation
◆ File report.pdf |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
◆ File photos.zip |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
ℹ Expires on 2026-10-27 (14 days)
│
└ Link: https://account.teambeam.de/transfer/get/2kfqnlw7td5199oextpglgte92k57xknlldg1lp8
```

Use `--password` (or `-P`) to protect the transfer with a password. Without a value, you are prompted for it. If the server requires a transfer password and none was given, you are prompted as well.

The expiration time is set by the server and cannot be chosen.

When the output is piped or captured, only the link is printed to stdout. This makes it easy to use the link in scripts:

```console
$ LINK=$(teambeamjs drop --password "$SECRET" report.pdf)
```

### `download`

By default, `download` will retrieve all new (_unread_) transfers
that have been sent to the current user. As a result, transfers will get
downloaded only once.

#### Filters

This filter can be changed using and combining these flags:

- `--include-old`: Include transfers that have been downloaded before and are thus no longer marked as _unread_
- `--include-sent`: Include transfers that have been _sent_ by the current user

#### Filenames

The files of a transfer can contain all sorts of characters. When downloading these files, this may cause problems on the
downloading host, where some of these characters may not be readable or have conflicting
purposes.

Therefore, by default, `teambeamjs` uses a unique ASCII-based identifier when
naming downloaded files, called the _objectId_. This avoids any conflicts or
problems and leads to unique filenames. The intended filename, as specified
by the uploader, can be looked up in the transfer's metadata JSON object
`transfer.json`.

Set the flag `--use-filename` to instead use the original filenames. Path
parts and characters that are not allowed in file names are replaced, and
duplicate names get a number.

#### Output

In a terminal, the closing line of each transfer shows the folder it was saved to. When the output is piped or
captured, the absolute path of each folder is printed to stdout instead, one per line, once the files and
`transfer.json` are in it. A script can handle each transfer as soon as it is done:

```console
$ teambeamjs download --interval 60 | while read -r dir; do ./process.sh "$dir"; done
```

#### Transfer metadata

When downloading a transfer, `teambeamjs` creates a JSON-encoded file containing
the metadata of the transfer. It is named `transfer.json` and located in the
downloaded transfer directory.

### `copy`

This command can be used to copy received transfer into a TeamBeam Transfer archive folder

```console
$ teambeamjs copy --folder 4711
✔ Found 3 transfers to copy

┌ Copy into archive folder 4711
│
◆ Copying |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 3/3
│
└ Done!
```

## Documentation

### Configuration file

`teambeamjs` uses a configuration file to persist the necessary server and account
credentials to interact with the TeamBeam system.

> [!IMPORTANT]
> The file contains sensitive credentials. `teambeamjs` makes it readable only by your user.

### Run command in a loop

You can provide the `--interval <delay>` option on the `download` or `copy` command run it in an endless loop with `<delay>` seconds in between each run.
This loop can be exited by using <kbd>Ctrl</kbd> + <kbd>C</kbd> or by manually killing `teambeamjs`'s process.

A failed run is reported and the loop carries on with the next one. When the login has expired, `teambeamjs`
logs in again with the stored credentials. Only problems you have to fix yourself, like a changed password, end the loop.

```console
$ teambeamjs download --interval 30
[09:41:03]
✔ Found 1 transfer

┌ Transfer 2kfqnlw7td5199oextpglgte92k57xknlldg1lp8
│
◆ File i1oks3z4tk |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
◆ File i1oks3z6t1 |■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100%
│
└ Saved to ~/Downloads/transfers/2kfqnlw7td5199oextpglgte92k57xknlldg1lp8

[09:41:39]
ℹ No new transfers found
⠦ Next run in 30s...
```

### Scripting

`teambeamjs` prints a command's result to stdout and everything else (status, progress, prompts, errors) to stderr.
In a terminal, the result is shown in the last line of the output, like `└ Link: https://…`. When stdout is piped or
captured, it gets the plain result instead: one link, address and link, or folder path per line, with nothing around
it. If a step fails, the output ends with `└ Failed` and the error, and the exit code is not 0. Ctrl+C ends it with
`└ Cancelled` when a step is running.

Without a terminal it asks for nothing: missing values make it stop with the flag to pass, and colors and progress bars
are turned off. Colors can also be turned off with `NO_COLOR=1`.

### Updates

Use the node package manager to keep `teambeamjs` up to date:

```console
npm update -g teambeamjs
```

If you installed `teambeamjs` from GitHub before (`npm install -g skalio/teambeamjs`), install it once from npm with
`npm install -g teambeamjs`. It replaces the GitHub installation, and `npm update` works from then on.

## Release History

- v2.0.0 (unreleased) Moves to the skp-server API v2, adds drop transfers and makes `teambeamjs` fit for scripts.
  - new `drop` command: upload files and get a download link to share yourself
  - uploads run in resumable chunks and are cancelled cleanly on errors or <kbd>Ctrl</kbd> + <kbd>C</kbd>
  - logs in again with the stored credentials when the login has expired, and watch loops carry on after a failed run
  - every command shows its steps in a frame; in a terminal the result is shown in the frame's closing line
  - the result goes to stdout, everything else to stderr; without a terminal, missing values stop the command instead of waiting for input
  - `--use-filename` creates safe and unique file names
  - the config file is readable only by its owner
  - `init` suggests https://account.teambeam.de as the host
  - Breaking changes:
    - requires Node.js 22 or later
    - `download` prints the folder of each downloaded transfer on stdout
    - `upload` prints every recipient's address and link on stdout, separated by a tab
    - `download` no longer downloads your own drop transfers unless `--include-sent` is set
    - `transfer.json` holds the transfer in its API v2 form
- v1.0.1 2025-11-04 Fixed downloading of password-protected transfers.
- v1.0.0 2025-05-26 Reimplemented the entire tool from scratch using modern TypeScript to support the next generation of the TeamBeam platform.
  - Breaking changes:
    - removed support for the legacy TeamBeam platform
    - replaced copy command flag `-d`/`--drive` with `-f`/`--folder`
    - removed `--config` option to all commands
    - changed config file location and schema
- v0.3.1 2022-07-05 Files are now uploaded sequentially - one upload waiting before the next starts in order to prevent RateLimitExceptions. Lifting versions of dependencies.
- v0.3.0 2022-03-02 Adding new feature to copy received transfers to a drive folder. Interval actions now re-login on lost user sesion. Lifting versions of dependencies.
- v0.2.4 2019-06-20 Fixing issue with zipping folders prior to uploading. Lifting versions of dependencies.
- v0.2.3 2018-12-21 Fixing issue where uploads without content-length were rejected.
- v0.2.2 2018-07-24 Fixing issue where files without name extension could not be uploaded. Fixed download of already downloaded transfers.
- v0.2.1 2017-10-26 Fixing issue with number as transfer passphrase. Better temp folder support
- v0.2.0 2017-10-26 Fixing special characters issue. Proxy Support. Support for uploading directories. Quiet output flag. Support for IDN domains in E-Mail addresses.
- v0.1.3 2016-03-23 Fixing download; adding progress information when `--verbose`
- v0.1.2 2016-03-08 Adds support for download-intervals
- v0.1.1 2016-02-23 Adds support for transfer passwords
- v0.1.0 2016-01-26 Initial Release

`teambeamjs` releases are available on [npm](https://www.npmjs.com/package/teambeamjs) and [GitHub](https://github.com/skalio/teambeamjs/releases).

## License

Copyright (c) 2015-2026 Skalio GmbH <support@teambeam.de>

Licensed under the MIT license.
