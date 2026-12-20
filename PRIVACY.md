# Airworthy privacy policy

Airworthy is a Forge app for Jira Cloud. It tracks FAA Airworthiness Directive (AD) obligations for an operator's serialized parts. This page explains what the app stores, where the data lives and what leaves your site.

## Data the app stores

- **Fleet records:** aircraft registrations, components (make, model, serial number), install and removal history, flight hours, and compliance records (completed inspections and their notes).
- **AD data:** public AD text from the Federal Register, the rules extracted from it, verification results and reviewers' notes.
- **Jira links:** the keys of the compliance task issues the app creates, and app settings such as the chosen compliance project.
- **Atlassian account IDs:** recorded when someone approves a rule, decides whether an AD applies, or acknowledges a coverage warning. The app stores no names, email addresses or other personal details.

## Where it is stored

All app data is stored in **Forge SQL**, Atlassian's hosted database for Forge apps, inside Atlassian's cloud. The app runs no servers or databases of its own. The developer has no access to your app data.

## What leaves Atlassian

The only outside request is a read-only search of the public Federal Register: a manufacturer name such as 'McCauley' (the name you type, or, for the daily check, the makes in your fleet) or an AD's Federal Register document number. No fleet records, registrations, serial numbers, account IDs or Jira content are ever sent outside Atlassian. The install screen's generic notice that the app "shares personal data" with `www.federalregister.gov` refers to this permission to make outside requests.

The app makes one kind of outside call: **read-only requests to the public Federal Register API** (`www.federalregister.gov`). A request carries either a manufacturer name (to search for ADs) or a Federal Register document number (to fetch an AD), plus a generic app User-Agent. No registrations, serial numbers, fleet records, Jira data or user details are sent.

## LLM use

The app uses **Forge LLM**, which Atlassian hosts, to turn an AD's text into a draft rule. Only the AD text, which is public, is sent to the model. Fleet records, Jira data and user details are never sent.

## Jira permissions

- `read:jira-work`: read a booking's labels for the dispatch check, and list projects for setup.
- `write:jira-work`: create compliance task issues in the project you choose.

## Sharing

Your data is not sold, rented or shared with anyone. It is used only to provide the app's features on your site.

## Logs

The app writes short operational logs, such as an issue key with "pass" or "block" for a dispatch check, or counts from the daily AD check. They contain no fleet records or personal details.

## Deletion

Uninstalling Airworthy removes the app's Forge SQL data, under Atlassian's Forge data-retention rules. Jira issues the app created, such as compliance tasks, belong to your site and stay in Jira until you delete them. In the app, **Reset demo** removes the demo data at any time.

## Contact

Questions or deletion requests: **bhoomiladia99@gmail.com**
