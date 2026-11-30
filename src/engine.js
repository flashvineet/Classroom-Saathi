const bank = {
  refraction: {
    title:'Refraction of Light', subject:'Science / Physics',
    definition:'Refraction is the bending of light when it passes from one transparent medium to another because its speed changes.',
    points:['Light travels at different speeds in different transparent materials.','When light enters a different medium at an angle, its direction can change.','A ray bends towards the normal when it enters a medium where it travels more slowly.','A ray bends away from the normal when it enters a medium where it travels faster.','A pencil partly immersed in water can appear bent.'],
    example:'A pencil placed in a glass of water can appear bent because light from the submerged part changes direction as it travels from water into air.',
    questions:[['What is refraction?','The change in direction of light as it passes between media because its speed changes.'],['Why can a pencil in water appear bent?','Light from the part under water refracts as it passes from water into air.'],['What is the normal?','An imaginary line perpendicular to the surface at the point where the ray strikes it.'],['Name one everyday example of refraction.','A straw or pencil appearing bent in a glass of water.'],['What happens to light when it enters a different medium?','Its speed changes and, if it enters at an angle, its direction may change.']]
  },
  photosynthesis: {
    title:'Photosynthesis',subject:'Science / Biology',
    definition:'Photosynthesis is the process by which green plants use light energy to make food from carbon dioxide and water, releasing oxygen.',
    points:['Photosynthesis mainly takes place in leaves.','Chlorophyll in chloroplasts absorbs light energy.','Plants take in carbon dioxide from the air and water through their roots.','Light energy helps convert these raw materials into glucose.','Oxygen is released as a by-product.'],
    example:'A plant kept in sunlight can make food in its leaves. Without sufficient light, photosynthesis cannot occur at its normal rate.',
    questions:[['What is photosynthesis?','The process by which green plants use light energy to make food.'],['Which pigment absorbs light energy?','Chlorophyll.'],['Which gas do plants take in?','Carbon dioxide.'],['Which gas is released?','Oxygen.'],['Where does photosynthesis mainly occur?','In leaves, inside chloroplasts.']]
  },
  water: {
    title:'The Water Cycle',subject:'Science / Geography',
    definition:'The water cycle is the continuous movement of water between Earth’s surface and the atmosphere.',
    points:['The Sun heats water in oceans, rivers and lakes.','Evaporation changes liquid water into water vapour.','Water vapour cools and condenses to form clouds.','Precipitation returns water to Earth as rain, snow or hail.','Water collects in water bodies and the cycle continues.'],
    example:'After rain, sunlight warms puddles. Some water evaporates, later forms clouds and may return as rain.',
    questions:[['What is evaporation?','The change of liquid water into water vapour.'],['What is condensation?','The change of water vapour into tiny liquid droplets.'],['What provides energy for the water cycle?','The Sun.'],['What is precipitation?','Water falling from clouds as rain, snow or hail.'],['Why is it called a cycle?','Because water continuously moves through repeating stages.']]
  },
  fractions: {
    title:'Understanding Fractions',subject:'Mathematics',
    definition:'A fraction represents a part of a whole. It is written as a numerator over a denominator.',
    points:['The denominator tells how many equal parts make the whole.','The numerator tells how many of those parts are being considered.','3/4 means three of four equal parts.','Equivalent fractions represent the same value, such as 1/2 and 2/4.','A whole must be divided into equal parts.'],
    example:'If a pizza is cut into four equal slices and you take three, you have 3/4 of the pizza.',
    questions:[['In 3/5, what is the numerator?','3.'],['What does the denominator tell us?','The whole is divided into five equal parts.'],['Give a fraction equivalent to 1/2.','2/4 or 3/6.'],['What fraction is one part out of four equal parts?','1/4.'],['What is 1/4 + 1/4?','2/4, which simplifies to 1/2.']]
  }
}
export function generateResources(text) {
  const t=text.trim().toLowerCase()
  const key=t.includes('refraction')||t.includes('अपवर्तन')?'refraction':t.includes('photosynthesis')?'photosynthesis':t.includes('water cycle')?'water':t.includes('fraction')?'fractions':null
  const grade=(text.match(/(?:class|grade|कक्षा)\s*(\d{1,2})/i)||[])[1]
  const item=key?bank[key]:null
  if(!item){
    const topic=text.replace(/^(please|can you|could you|explain|prepare|make|create)\\s+/i,'').slice(0,90)
    return {title:topic||'Your classroom resource',grade:grade?`Class ${grade}`:'Your class',subject:'To be confirmed',confidence:'Generic draft — teacher review required',notes:['Your request has been captured. This prototype currently has reviewed sample templates for refraction, photosynthesis, the water cycle and fractions.','For other topics, add key points or consult your approved textbook before using generated material.'],example:'Try: “Explain refraction to Class 9, create a simple diagram and prepare five questions.”',questions:[['What is the main idea of this topic?','Verify the answer using your approved lesson material.'],['Can you give one real-life example?','Add an example relevant to the students.'],['What is one possible misconception?','Identify and discuss a likely misconception.']],visual:'generic'}
  }
  return {title:item.title,grade:grade?`Class ${grade}`:'Your class',subject:item.subject,confidence:'Sample template — teacher review required',notes:[item.definition,...item.points],example:item.example,questions:item.questions.map(([q,a])=>({q,a})),visual:key}
}
export const suggestions=[
'Explain refraction to Class 9 students with a simple diagram and prepare five questions.',
'Teach photosynthesis to Class 7 and prepare short notes.',
'Explain the water cycle to Class 6 with a visual and quiz.',
'Teach fractions to Class 5 with an everyday example and practice questions.'
]
