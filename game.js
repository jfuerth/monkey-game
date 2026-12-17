const MONKEY_FRAMES = {
    walk: [1, 2, 3, 4, 5].map((n) => `assets/monkey/monkey_walk_${n}.png`),
    eat: [1, 2].map((n) => `assets/monkey/monkey_eat_banana_${n}.png`),
    idle: 'assets/monkey/monkey_idle.png',
};
// The drawings are 256px squares; this shows the monkey at about the size of
// the 100px square he replaces.
const MONKEY_SCALE = 110 / 256;
// Frames advanced per tick for each animation.
const MONKEY_ANIMATION_SPEED = { walk: 0.15, eat: 0.05, idle: 0 };
// Filled in once the images load; the button stays inactive until then.
const MONKEY_TEXTURES = { walk: [], eat: [], idle: null };

class Monkey {
    constructor(app, bananas) {
        this.app = app;
        this.bananas = bananas;
        this.graphics = new PIXI.AnimatedSprite(MONKEY_TEXTURES.walk);
        this.graphics.anchor.set(0.5);
        this.animation = null;
        this.setAnimation('walk');
        this.facing = 1; // 1 faces right (as drawn), -1 faces left
        this.applyFacing();
        this.graphics.x = app.screen.width / 2;
        this.graphics.y = app.screen.height / 2;
        
        this.startX = 0;
        this.startY = 0;
        this.endX = 0;
        this.endY = 0;
        this.moveProgress = 0;
        this.moveSpeed = 0.008;
        
        this.bananaDropped = false;
        this.bananaDropProgress = 0;
        this.bananaChance = 0;
        
        this.state = 'idle'; // 'idle', 'moving', 'slipping', 'eating'
        this.slipTimer = 0;
        this.eatTimer = 0;
        this.collidedBanana = null;
        this.isRetry = false;
        this.droppedBanana = null; // Track the banana this monkey dropped
        
        app.stage.addChild(this.graphics);
    }
    
    setAnimation(name) {
        if (this.animation === name) return;
        this.animation = name;
        this.graphics.textures = name === 'idle' ? [MONKEY_TEXTURES.idle] : MONKEY_TEXTURES[name];
        this.graphics.animationSpeed = MONKEY_ANIMATION_SPEED[name];
        this.graphics.play();
    }

    applyFacing() {
        this.graphics.scale.set(this.facing * MONKEY_SCALE, MONKEY_SCALE);
    }

    getRandomEdgePoint() {
        const edge = Math.floor(Math.random() * 4);
        let x, y;
        
        switch(edge) {
            case 0: // top edge
                x = Math.random() * this.app.screen.width;
                y = 0;
                break;
            case 1: // right edge
                x = this.app.screen.width;
                y = Math.random() * this.app.screen.height;
                break;
            case 2: // bottom edge
                x = Math.random() * this.app.screen.width;
                y = this.app.screen.height;
                break;
            case 3: // left edge
                x = 0;
                y = Math.random() * this.app.screen.height;
                break;
        }
        
        return { x, y, edge };
    }
    
    startNewPath(isRetry = false) {
        if (this.state !== 'moving' || this.state === 'slipping') {
            const start = this.getRandomEdgePoint();
            let end = this.getRandomEdgePoint();
            
            while (start.edge === end.edge) {
                end = this.getRandomEdgePoint();
            }
            
            this.startX = start.x;
            this.startY = start.y;
            this.endX = end.x;
            this.endY = end.y;
            
            this.graphics.x = this.startX;
            this.graphics.y = this.startY;

            // Straight up or down keeps the drawn, right-facing pose.
            this.facing = this.endX < this.startX ? -1 : 1;
            this.applyFacing();
            this.graphics.rotation = 0;
            this.setAnimation('walk');
            
            this.moveProgress = 0;
            this.state = 'moving';
            this.isRetry = isRetry;
            this.droppedBanana = null; // Clear any previously dropped banana
            
            // Determine banana drop chance (only for non-retry paths)
            if (!isRetry) {
                this.bananaChance = Math.random() * 100;
                this.bananaDropped = false;
                if (this.bananaChance > 60) {
                    this.bananaDropProgress = Math.random(); // Random position along path
                }
            } else {
                this.bananaDropped = true; // No banana drops on retries
            }
            
            console.log('Starting path from', start, 'to', end, 'isRetry:', isRetry);
            
            return true;
        }
        return false;
    }
    
    checkCollision(banana) {
        const dx = this.graphics.x - banana.graphics.x;
        const dy = this.graphics.y - banana.graphics.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        return distance < 50 + banana.size; // 50 is half the monkey size
    }
    
    update(delta) {
        // Handle different states
        if (this.state === 'slipping') {
            this.slipTimer += delta / 60; // Convert to seconds
            if (this.slipTimer >= 1) { // 1 second slip
                const strategy = document.querySelector('input[name="strategy"]:checked').value;
                if (strategy === 'tryagain') {
                    this.startNewPath(true); // Retry without dropping banana
                } else if (strategy === 'eat') {
                    this.state = 'eating';
                    this.eatTimer = 0;
                    this.graphics.rotation = 0;
                    this.setAnimation('eat');
                }
                return false;
            }
            this.graphics.rotation += 0.1 * delta; // Spin while slipping
            return false;
        }
        
        if (this.state === 'eating') {
            // Another monkey sharing this banana finished it and removed it,
            // so there is nothing left to eat: walk on.
            if (this.collidedBanana && !this.bananas.includes(this.collidedBanana)) {
                this.collidedBanana = null;
                this.state = 'moving';
                this.eatTimer = 0;
                this.setAnimation('walk');
                return false;
            }

            this.eatTimer += delta / 60;

            // Shrink the banana gradually
            if (this.collidedBanana) {
                const shrinkRate = this.collidedBanana.originalSize / 5; // Shrink to zero over 5 seconds
                this.collidedBanana.shrink(shrinkRate * (delta / 60));
            }
            
            if (this.eatTimer >= 5) { // 5 seconds to eat
                // Remove the banana
                const bananaIndex = this.bananas.indexOf(this.collidedBanana);
                if (bananaIndex > -1) {
                    this.bananas[bananaIndex].destroy();
                    this.bananas.splice(bananaIndex, 1);
                }
                this.collidedBanana = null;
                
                // Continue on the original path
                this.state = 'moving';
                this.eatTimer = 0;
                this.setAnimation('walk');
                // Don't return true - keep moving!
            }
            return false;
        }
        
        if (this.state === 'moving') {
            this.moveProgress += this.moveSpeed;
            
            // Check collisions with bananas
            for (const banana of this.bananas) {
                // Skip collision check with the banana this monkey just dropped
                if (banana === this.droppedBanana) continue;
                
                if (this.checkCollision(banana)) {
                    this.state = 'slipping';
                    this.slipTimer = 0;
                    this.setAnimation('idle');
                    this.collidedBanana = banana;
                    banana.incrementSlipCount(); // Increment the slip count
                    console.log('Monkey slipped on banana!');
                    return false;
                }
            }
            
            // Check if we should drop a banana
            if (!this.bananaDropped && this.bananaChance > 60 && this.moveProgress >= this.bananaDropProgress) {
                const bananaX = this.startX + (this.endX - this.startX) * this.bananaDropProgress;
                const bananaY = this.startY + (this.endY - this.startY) * this.bananaDropProgress;
                const bananaSize = this.bananaChance - 50; // Size between 10-50
                
                const banana = new Banana(this.app, bananaX, bananaY, bananaSize);
                this.bananas.push(banana);
                this.droppedBanana = banana; // Remember which banana we dropped
                this.bananaDropped = true;
            }
            
            if (this.moveProgress >= 1) {
                this.moveProgress = 1;
                this.state = 'idle';
                this.graphics.x = this.endX;
                this.graphics.y = this.endY;
                return true; // Path completed
            }
            
            this.graphics.x = this.startX + (this.endX - this.startX) * this.moveProgress;
            this.graphics.y = this.startY + (this.endY - this.startY) * this.moveProgress;
        }
        
        return false; // Path not completed yet
    }
    
    destroy() {
        this.app.stage.removeChild(this.graphics);
        this.graphics.destroy();
    }
}

class Banana {
    constructor(app, x, y, size) {
        this.app = app;
        this.x = x;
        this.y = y;
        this.size = Math.max(10, Math.min(50, size)); // Clamp size between 10 and 50
        this.originalSize = this.size;
        this.slipCount = 0;
        
        this.graphics = new PIXI.Graphics();
        this.graphics.beginFill(0xFFFF00);
        this.graphics.drawCircle(0, 0, this.size);
        this.graphics.endFill();
        this.graphics.x = x;
        this.graphics.y = y;
        
        app.stage.addChild(this.graphics);
        
        // Create text for slip count
        this.slipText = new PIXI.Text('', {
            fontFamily: 'Arial',
            fontSize: 16,
            fill: 0x000000,
            fontWeight: 'bold'
        });
        this.slipText.anchor.set(0.5);
        this.slipText.x = x;
        this.slipText.y = y;
        app.stage.addChild(this.slipText);
    }
    
    shrink(amount) {
        this.size = Math.max(0, this.size - amount);
        // Redraw the banana with new size
        this.graphics.clear();
        if (this.size > 0) {
            this.graphics.beginFill(0xFFFF00);
            this.graphics.drawCircle(0, 0, this.size);
            this.graphics.endFill();
        }
    }
    
    incrementSlipCount() {
        this.slipCount++;
        this.slipText.text = this.slipCount.toString();
    }
    
    update(delta) {
        // Bananas can have their own animation if needed
    }
    
    destroy() {
        this.app.stage.removeChild(this.graphics);
        this.app.stage.removeChild(this.slipText);
        this.graphics.destroy();
        this.slipText.destroy();
    }
}

const app = new PIXI.Application({
    width: 800,
    height: 600,
    backgroundColor: 0x1099bb,
});

document.getElementById('game-container').appendChild(app.view);

let score = 0;
const monkeys = [];
const bananas = [];

const scoreText = new PIXI.Text('Score: 0', {
    fontFamily: 'Arial',
    fontSize: 24,
    fill: 0xffffff,
    align: 'center'
});
scoreText.x = 10;
scoreText.y = 10;
app.stage.addChild(scoreText);

const button = new PIXI.Graphics();
button.beginFill(0x00FF00);
button.drawRoundedRect(0, 0, 150, 50, 10);
button.endFill();
button.x = app.screen.width / 2 - 75;
button.y = app.screen.height - 100;
button.interactive = false; // Enabled once the monkey images load
button.buttonMode = true;
app.stage.addChild(button);

const buttonText = new PIXI.Text('Click Me!', {
    fontFamily: 'Arial',
    fontSize: 20,
    fill: 0x000000,
    align: 'center'
});
buttonText.x = button.x + 75 - buttonText.width / 2;
buttonText.y = button.y + 25 - buttonText.height / 2;
app.stage.addChild(buttonText);

PIXI.Assets.load([...MONKEY_FRAMES.walk, ...MONKEY_FRAMES.eat, MONKEY_FRAMES.idle])
    .then((textures) => {
        MONKEY_TEXTURES.walk = MONKEY_FRAMES.walk.map((path) => textures[path]);
        MONKEY_TEXTURES.eat = MONKEY_FRAMES.eat.map((path) => textures[path]);
        MONKEY_TEXTURES.idle = textures[MONKEY_FRAMES.idle];
        button.interactive = true;
    })
    .catch((error) => {
        // Show the failure on screen, or the button just looks broken.
        buttonText.text = 'Images failed';
        buttonText.x = button.x + 75 - buttonText.width / 2;
        console.error(
            'Could not load the monkey images. Serve the game with `npm start`; ' +
            'browsers block image loading from file:// pages.',
            error,
        );
    });

button.on('pointerdown', () => {
    // Create a new monkey
    const monkey = new Monkey(app, bananas);
    monkey.startNewPath();
    monkeys.push(monkey);
});

app.ticker.add((delta) => {
    // Update all monkeys
    for (let i = monkeys.length - 1; i >= 0; i--) {
        const monkey = monkeys[i];
        if (monkey.update(delta)) {
            score += 10;
            scoreText.text = `Score: ${score}`;
            // Remove monkey when it completes its path
            monkey.destroy();
            monkeys.splice(i, 1);
        }
    }
    
    // Update all bananas
    for (const banana of bananas) {
        banana.update(delta);
    }
});