'use strict';

// Frame count, representative variation, and source exercise title.
const EXERCISE_IMAGES = {
 "press": [
  2,
  true,
  "Leverage Chest Press"
 ],
 "fly": [
  2,
  false,
  "Butterfly"
 ],
 "shoulder": [
  2,
  true,
  "Leverage Shoulder Press"
 ],
 "lateral": [
  2,
  false,
  "Standing Low-Pulley Deltoid Raise"
 ],
 "shrug": [
  2,
  false,
  "Dumbbell Shrug"
 ],
 "pushdown": [
  2,
  false,
  "Triceps Pushdown - Rope Attachment"
 ],
 "eztri": [
  2,
  true,
  "Decline EZ Bar Triceps Extension"
 ],
 "french": [
  2,
  false,
  "Standing Dumbbell Triceps Extension"
 ],
 "incline": [
  2,
  true,
  "Leverage Incline Chest Press"
 ],
 "overhead": [
  2,
  false,
  "Cable Rope Overhead Triceps Extension"
 ],
 "face": [
  2,
  false,
  "Face Pull"
 ],
 "lat": [
  2,
  false,
  "Wide-Grip Lat Pulldown"
 ],
 "low": [
  2,
  false,
  "Seated Cable Rows"
 ],
 "high": [
  2,
  true,
  "Leverage High Row"
 ],
 "crunch": [
  2,
  false,
  "Ab Crunch Machine"
 ],
 "ropecrunch": [
  2,
  false,
  "Rope Crunch"
 ],
 "bird": [
  1,
  false,
  "Bird dog"
 ],
 "ropecurl": [
  2,
  true,
  "Cable Hammer Curls - Rope Attachment"
 ],
 "ezcurl": [
  2,
  false,
  "EZ-Bar Curl"
 ],
 "hammer": [
  2,
  false,
  "Hammer Curls"
 ],
 "wood": [
  2,
  false,
  "Standing Cable Wood Chop"
 ],
 "straight": [
  2,
  false,
  "Straight-Arm Pulldown"
 ],
 "neutral": [
  2,
  false,
  "V-Bar Pulldown"
 ],
 "onearm": [
  2,
  false,
  "Seated One-arm Cable Pulley Rows"
 ],
 "extension": [
  2,
  false,
  "Leg Extensions"
 ],
 "curl": [
  2,
  false,
  "Seated Leg Curl"
 ],
 "adductor": [
  2,
  false,
  "Thigh Adductor"
 ],
 "abductor": [
  2,
  false,
  "Thigh Abductor"
 ],
 "dead": [
  2,
  true,
  "Leverage Deadlift"
 ],
 "hip": [
  2,
  true,
  "Barbell Hip Thrust"
 ],
 "calf": [
  2,
  true,
  "Seated Calf Raise"
 ],
 "leg": [
  2,
  true,
  "Leg Press"
 ]
};

Object.assign(EXERCISE_IMAGES,Reactor.gymImages());
