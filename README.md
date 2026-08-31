# Store web app
A modern e-commerce web app built with Node.js, Express, React, and Tailwind CSS.
It uses Sequelize for data management and runs in Docker and Kubernetes with Prometheus, Grafana, and Loki for monitoring and logging. *(For a sneak peek of the app, scroll to the bottom to see a screenshot)*
## Getting Started

### 0. Prerequisites

You need to have the following installed:

* Linux - required because of the way the Go Proxy handles the application
* Docker
* Kubernetes
* [Task](https://taskfile.dev/docs/installation)
* Minikube or Kind
* Helm

### 1. Deploy the application

First, run:

```bash
task 3
```

This builds the application Docker images, deploys the main application and monitoring namespace, and installs the NFS storage provisioner.

After the deployment is complete, the application can be accessed through the configured Go Proxy address.

## How to Clean
Simply run `task clean`.

## Preview
![](screenshots/1.png)
For more preview check screenshots directory.