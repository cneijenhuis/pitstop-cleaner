# static-deployment Specification

## Purpose
How the game is built and published as a static site on GitHub Pages under a sub-path.

## Requirements

### Requirement: Sub-path static build
The production build SHALL be a static site whose asset URLs are relative so it works when served from the `/pitstop-cleaner/` sub-path.

#### Scenario: Served from the sub-path
- **WHEN** the build output is served under `/pitstop-cleaner/`
- **THEN** all scripts, styles and assets load without 404s

### Requirement: Automatic deploy
A GitHub Actions workflow SHALL build and test the project on every push to `main` and deploy the build to GitHub Pages when both succeed.

#### Scenario: Push to main
- **WHEN** a commit is pushed to `main` and the tests pass
- **THEN** the new build is published to GitHub Pages

#### Scenario: Failing tests
- **WHEN** a commit is pushed to `main` and a test fails
- **THEN** nothing is deployed
