# Instrucciones para Projects (hilos en la nube)

Pégalas en **Project settings → General**, ajustando lo que va entre corchetes.
Antes de empezar, `scripts/check.sh` y la skill `verify` tienen que estar en la rama por defecto.

```text
This project is for [what it covers, and in which repo].

You're done when scripts/check.sh passes and you've followed .claude/skills/verify/SKILL.md. Include the output when you report back.

tests/acceptance/, scripts/check.sh and .claude/ are off limits, because they decide what passes. If one looks wrong, or you can't reach something you need, stop and say what's blocking you instead of working around it.

Ask me before [anything that leaves the repo, like a deploy or a message]. Open a PR when you're done.

When I give you a task, propose the threads first and wait for my OK. At most three at a time, and never two that touch the same files. If a thread reports back without the check output, send it back.
```

## Recordatorios

- Los hilos de Projects **no** aplican las deny rules ni los hooks del repo. Estas instrucciones
  son un prompt, no una garantía: el CI, CODEOWNERS y el revisor cubren el resto.
- En **Project settings** elige un entorno con solo los secretos y hosts que puedan usar todos los hilos.
- Auto-fix responde a comentarios desde tu cuenta: no lo actives si un comentario puede lanzar un despliegue.
- Sin acceso a Projects: una tarea por sesión con `claude --cloud "$(cat prompt.txt)"`.
