# Security policy

## Supported versions

Only the latest release on npm receives security fixes.

## Reporting a vulnerability

Do not open a public issue. Use GitHub's private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. The maintainer aims to reply within 7 days.

## In scope

- The `ds` CLI or API writing, compressing or deleting files outside the configured output directory, or following symbolic links out of the project.
- A generator command executed through a shell or with arguments taken from untrusted input.

## Out of scope

- A specific site built with `@ai.all/ds`. Report those to the site's owner.
- Vulnerabilities in the framework or generator that DS runs.
