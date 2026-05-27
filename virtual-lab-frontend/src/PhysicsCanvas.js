import React, { useEffect, useRef } from 'react';
import Matter from 'matter-js';
import { io } from 'socket.io-client';

const PhysicsCanvas = ({ onUpdateBodyCount, restitution, onUpdateTelemetry, kp, ki, kd, targetAlt, disturbanceTrigger, activeTool }) => {
  const sceneRef = useRef(null);
  const engineRef = useRef(null);
  const socketRef = useRef(null);
  const propsRef = useRef({ onUpdateBodyCount, restitution, onUpdateTelemetry, kp, ki, kd, targetAlt, activeTool });

  useEffect(() => {
    propsRef.current = { onUpdateBodyCount, restitution, onUpdateTelemetry, kp, ki, kd, targetAlt, activeTool };
  }, [onUpdateBodyCount, restitution, onUpdateTelemetry, kp, ki, kd, targetAlt, activeTool]);

  useEffect(() => {
    socketRef.current = io('http://localhost:3002');
    const { Engine, Render, World, Bodies, Mouse, MouseConstraint, Events, Runner } = Matter;
    
    const engine = Engine.create();
    engineRef.current = engine;

    const render = Render.create({
      element: sceneRef.current,
      engine: engine,
      options: { width: 600, height: 400, background: '#010A15', wireframes: false }
    });

    const ground = Bodies.rectangle(300, 395, 610, 10, { isStatic: true, render: { fillStyle: '#00F5FF', opacity: 0.3 } });
    World.add(engine.world, [ground]);

    const mouse = Mouse.create(render.canvas);
    const mouseConstraint = MouseConstraint.create(engine, { mouse: mouse, constraint: { stiffness: 0.2, render: { visible: false } } });
    World.add(engine.world, mouseConstraint);

    // 🔴 MULTIPLAYER 1: Spawn blocks created by OTHER players (They will be pink)
    socketRef.current.on('body:created', (data) => {
      const newBox = Bodies.rectangle(data.x, data.y, 40, 40, { 
        id: data.id, // Use the server's official ID
        restitution: 0.6, 
        render: { fillStyle: '#FF0055' } // Pink color to tell them apart!
      });
      World.add(engine.world, [newBox]);
    });

    // 🔴 MULTIPLAYER 2: Receive physics updates from the server
    socketRef.current.on('world:snapshot', (snapshot) => {
      const bodies = engine.world.bodies;
      snapshot.bodies.forEach(update => {
        const body = bodies.find(b => b.id === update.id);
        if (body && !body.isStatic) {
          Matter.Body.setPosition(body, { x: update.x, y: update.y });
          Matter.Body.setVelocity(body, { x: update.vx, y: update.vy });
        }
      });
    });

    // 🔴 MULTIPLAYER 3: Broadcast our blocks to the server continuously
    const syncInterval = setInterval(() => {
      const bodies = engine.world.bodies.filter(b => !b.isStatic);
      if (bodies.length > 0) {
        const updates = bodies.map(b => ({
          id: b.id, x: b.position.x, y: b.position.y, vx: b.velocity.x, vy: b.velocity.y, a: b.angle
        }));
        socketRef.current.emit('body:updates', updates);
      }
    }, 33);

    let errorSum = 0; 
    Events.on(mouseConstraint, 'mousedown', (event) => {
      const { activeTool, restitution } = propsRef.current;
      const mousePosition = event.mouse.position;

      if (activeTool === 'spawn') {
        const newBox = Bodies.rectangle(mousePosition.x, mousePosition.y, 40, 40, { restitution, render: { fillStyle: '#00F5FF' } });
        World.add(engine.world, [newBox]);
        
        // 🔴 MULTIPLAYER 4: Tell server we spawned a block, and save the official ID it gives us
        socketRef.current.emit('body:create', { shape: 'rectangle', x: mousePosition.x, y: mousePosition.y }, (response) => {
          if (response && response.ok) {
            newBox.id = response.id; // Sync local ID with Server ID!
          }
        });
      }
    });

    Events.on(engine, 'beforeUpdate', () => {
      const bodies = engine.world.bodies.filter(b => !b.isStatic);
      if (bodies.length > 0) {
        const { kp, ki, kd, targetAlt, onUpdateTelemetry, onUpdateBodyCount } = propsRef.current; 
        const box = bodies[bodies.length - 1]; 
        const currentAlt = 400 - box.position.y;
        
        if (Math.abs(targetAlt - currentAlt) < 150) {
          const error = targetAlt - currentAlt;
          errorSum += error;
          let force = (error * kp) + (errorSum * ki) + (box.velocity.y * kd); 
          const clampedForce = Math.max(-5, Math.min(5, force));
          Matter.Body.applyForce(box, box.position, { x: 0, y: -clampedForce * 0.001 });
        } else { errorSum = 0; }
        
        onUpdateTelemetry(currentAlt.toFixed(2));
        onUpdateBodyCount(bodies.length);
      }
    });

    const runner = Runner.create();
    Runner.run(runner, engine);
    Render.run(render);

    return () => {
      Render.stop(render);
      Runner.stop(runner);
      clearInterval(syncInterval);
      socketRef.current.disconnect();
      render.canvas.remove();
    };
  }, []);

  return <div ref={sceneRef} style={{ borderRadius: '4px', border: '1px solid #00F5FF' }} />;
};

export default PhysicsCanvas;