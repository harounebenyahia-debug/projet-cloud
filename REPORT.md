# Rapport technique : Conteneurisation et orchestration

## 1. Objectif
Passer de la virtualisation lourde (VM) à la conteneurisation. J'ai conteneurisé une application à 4 services (frontend, API, MongoDB, Redis), puis je l'ai orchestrée en local avec Docker Compose et avec Kubernetes (Minikube).

## 2. Choix techniques
- Dockerfile API : build multi-stage. L'étape `deps` installe les dépendances de production, l'image finale copie seulement `node_modules` et le code. Elle est basée sur `node:20-alpine` (légère) et tourne avec l'utilisateur non-root `node`. Elle a un `HEALTHCHECK` et un `.dockerignore`.
- Dockerfile frontend : `nginx:alpine` avec une configuration reverse proxy. L'API reste ainsi interne et il n'y a pas de problème CORS.
- Compose : 2 réseaux isolés (`front-net`, `back-net`), 2 volumes nommés, `depends_on` avec healthcheck Mongo, uniquement le port 8090 exposé.
- Kubernetes : Deployments (replicas, requests/limits de ressources), Services (ClusterIP et NodePort), PVC pour Mongo, probes readiness et liveness sur `/api/health`, HPA (CPU 70 %, 2 à 6 réplicas).

## 3. Correspondance avec la grille
| Critère | Points | Où |
|---|---|---|
| Qualité des Dockerfile | 3 | `api/Dockerfile` (multi-stage, alpine, non-root), `frontend/Dockerfile` |
| Docker Compose | 3 | `docker-compose.yml` |
| Orchestrateur | 5 | `k8s/*.yaml`, scale, HPA, probes |
| Volumes et réseau | 3 | volumes Compose, PVC, DNS interne des Services, réseaux séparés |
| Rapport / reproductibilité | 3 | README.md et ce rapport, commandes complètes |
| Démo | 3 | voir section 5 |

## 4. Compose vs Kubernetes
| | Docker Compose | Kubernetes |
|---|---|---|
| Usage | développement, machine unique | production, cluster |
| Scalabilité | `--scale` manuel | replicas, HPA automatique |
| Auto-réparation | `restart:` simple | Deployment recrée les pods, probes |
| Réseau | réseaux Docker | Services + DNS du cluster |
| Données | volumes nommés | PV / PVC |

## 5. Scénario de démo (3 à 5 min)
1. `docker compose up -d --build`, ajout d'une tâche, `down` puis `up` : la tâche persiste.
2. `kubectl apply -f k8s/`, `kubectl get all -n tasks-app`.
3. `kubectl scale deployment api --replicas=5` : le badge « servi par » alterne entre les pods.
4. Suppression d'un pod : il est recréé automatiquement.

## 6. Variante AWS ECS
Pousser les images vers ECR, créer un cluster ECS Fargate et une Task Definition par service (équivalent des Deployments). Utiliser un Application Load Balancer devant le frontend et un volume EFS pour Mongo. Remplacer le « replicas » Kubernetes par le « desired count » du service ECS.

## 7. Limites
Mongo est en instance unique, sans réplication ni authentification (acceptable pour un TP). En production : secrets Kubernetes, ReplicaSet Mongo, Ingress avec TLS.
